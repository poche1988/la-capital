import { Sky, Environment } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Color, FogExp2, Vector3, type DirectionalLight, type HemisphereLight, type Mesh, type ShaderMaterial } from 'three'
import { playerRig } from './player/rig'
import { fly } from './fly/fly'
import { aerial, flightRange } from './realWorld/flightRange'
import { reliefAt } from '../world/relief'
import { useQualitySettings } from './quality/quality'
import { applyNight, debugClockOffset, fogDensity, nightUniform, skyAt, sunUniform, timeOfDay, timeUniform } from './timeOfDay'
import { rosarioHour, skyHourAt, sunDirectionAt } from './sun'
import { sfx } from './audio/sfx'
import { startWeatherFeed, stepWeather, weather, wetUniform } from './weather/weather'
import { gpu } from './gpu/registry'
import { cloudShader, cloudWind, weatherNoise } from './skyClouds'

const realSun = new Vector3()
const dayHaze = new Color('#94b1ce')
const grey = new Color()
/** Shared with the WebGL sky shader: how grey the sky is, and the lightning flash. */
const skyWeather = { uOvercast: { value: 0 }, uFlash: { value: 0 } }

const SUN_DISTANCE = 120
const SHADOW_EXTENT = 42
const shadowDirection = new Vector3()
const shadowRight = new Vector3()
const shadowUp = new Vector3()
/** Recompute the real sun this often (seconds): it moves a quarter of a degree a minute. */
const SUN_REFRESH = 2

/** Pulls a colour towards its own grey (overcast light has no hue) and darkens it a little. */
function overcastTint(c: Color, amount: number, darken: number): Color {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
  grey.setRGB(l * 0.96, l, l * 1.08)
  return c.lerp(grey, amount).multiplyScalar(1 - darken)
}

const clockOffset = debugClockOffset(globalThis.location?.search ?? '', rosarioHour(new Date()))

function tickClock(): void {
  timeOfDay.date = new Date(Date.now() + clockOffset)
  timeOfDay.clock = rosarioHour(timeOfDay.date)
  timeOfDay.hour = skyHourAt(timeOfDay.date)
  sunDirectionAt(timeOfDay.date, realSun)
}
tickClock()

/**
 * Sky, exponential fog and lighting driven by Rosario's real clock and weather. Everything is mutated in useFrame
 * (no React state): the sun follows the player so shadow resolution stays high, the colours follow the keyframes, and
 * clouds, rain and storms grey the sky, dim the sun, thicken the fog and flash lightning.
 */
export function Atmosphere() {
  const { shadows, shadowMapSize, fogFar } = useQualitySettings()
  const scene = useThree((s) => s.scene)
  const light = useRef<DirectionalLight>(null)
  const hemi = useRef<HemisphereLight>(null)
  const sky = useRef<Mesh>(null)
  // Ultra: the node-based sky (three's SkyMesh, with clouds) instead of drei's GLSL one.
  const gpuSky = useMemo(() => gpu.kit?.sky() ?? null, [])

  useEffect(() => {
    if (sky.current) sky.current.renderOrder = -1100
    const material = sky.current?.material as ShaderMaterial | undefined
    if (!material) return
    const noise = weatherNoise()
    // Sky travels with the camera. The stock shader assumes the camera is at the world origin.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('vWorldPosition - cameraPos )', 'vWorldPosition - cameraPosition )')
        .replace('void main() {', cloudShader + 'uniform float uOvercast;\nuniform float uFlash;\nvoid main() {')
        .replace('gl_FragColor = vec4( retColor, 1.0 );', `
          float elevation = max(direction.y, 0.0);
          float evening = 1.0 - smoothstep(0.12, 0.45, vSunDirection.y);
          float midnight = 1.0 - smoothstep(-0.27, 0.05, vSunDirection.y);
          float facing = max(0.0, dot(direction, vSunDirection));
          vec3 horizon = mix(vec3(0.94,0.32,0.26),vec3(2.1,0.68,0.19),pow(facing, 4.0));
          vec3 twilight = mix(horizon, vec3(0.36,0.108,0.255),smoothstep(0.0,0.36,elevation));
          twilight = mix(twilight, vec3(0.052,0.055,0.18),smoothstep(0.25,0.88,elevation));
          twilight += vec3(1.4,0.53,0.16) * pow(facing, 80.0);
          twilight += vec3(6.0,3.5,1.3) * smoothstep(0.99955,0.9997,facing);
          vec3 dusk = mix(twilight, mix(vec3(0.045,0.046,0.12),vec3(0.004,0.007,0.03),smoothstep(0.0,0.52,elevation)), midnight);
          vec3 daylight = mix(vec3(.58,.68,.81),vec3(.085,.285,.63),smoothstep(0.,.21,elevation));
          daylight = mix(daylight,vec3(.045,.18,.46),smoothstep(.24,.95,elevation));
          daylight += vec3(1.0,.77,.45)*pow(facing,32.) + vec3(7.)*smoothstep(.9995,.9998,facing);
          vec3 graded = mix(mix(daylight,min(retColor,vec3(1.)),.13),dusk,evening);
          graded = cloudLight(graded, direction, vSunDirection, uOvercast, midnight);
          float lum = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          vec3 cloudy = vec3(lum * 0.96, lum, lum * 1.08) * (1.0 - 0.45 * uOvercast) + vec3(0.025, 0.027, 0.03) * uOvercast;
          gl_FragColor = vec4(mix(graded, cloudy, uOvercast * 0.88) + vec3(0.75, 0.8, 1.0) * uFlash, 1.0);
        `)
      Object.assign(shader.uniforms, skyWeather, {skyNoise:{value:noise},cloudWind:{value:cloudWind}})
    }
    material.needsUpdate = true
    return () => noise.dispose()
  }, [])

  useEffect(() => {
    scene.fog = new FogExp2('#f1d9bc', fogDensity(fogFar, 1))
    return () => {
      scene.fog = null
    }
  }, [scene, fogFar])

  useEffect(() => {
    const sun = light.current
    if (!sun) return
    scene.add(sun.target)
    return () => {
      scene.remove(sun.target)
    }
  }, [scene])

  useEffect(() => {
    const sun = light.current
    if (!sun) return
    const cam = sun.shadow.camera
    cam.left = -SHADOW_EXTENT
    cam.right = SHADOW_EXTENT
    cam.top = SHADOW_EXTENT
    cam.bottom = -SHADOW_EXTENT
    cam.near = 1
    cam.far = 300
    cam.updateProjectionMatrix()
  }, [])

  useEffect(() => {
    const sun = light.current
    if (!sun) return
    sun.shadow.map?.dispose()
    sun.shadow.map = null
  }, [shadowMapSize])

  useEffect(() => startWeatherFeed(), [])
  // Image-based light follows the sun: a blue sky by day, the warm sunset map at dusk and night.
  const [daylight, setDaylight] = useState(() => realSun.y > 0.28)
  useEffect(() => {
    const timer = window.setInterval(() => setDaylight(realSun.y > 0.28), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const sinceSun = useRef(0)
  const shadowTurn = useRef(false)

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    sinceSun.current += dt
    if (sinceSun.current > SUN_REFRESH) {
      sinceSun.current = 0
      tickClock()
    }
    if (stepWeather(dt)) sfx.thunder(1 + Math.random() * 5)
    const overcast = weather.overcast
    const rain = weather.rain
    const bearing = weather.windFrom * Math.PI / 180
    const drift = dt * weather.wind * .022 / 1100
    cloudWind.x += drift * Math.sin(bearing)
    cloudWind.y -= drift * Math.cos(bearing)
    // Lightning flickers: two or three strokes inside one flash.
    const flash = weather.flash > 0 ? weather.flash * (0.55 + 0.45 * Math.sin(clock.elapsedTime * 55)) : 0
    wetUniform.value = weather.wet
    skyWeather.uOvercast.value = overcast
    skyWeather.uFlash.value = flash * 0.6

    const state = skyAt(timeOfDay.hour)
    // Real sun position over Rosario now (sun.ts); the keyframes keep colours and light levels.
    state.sunDir.copy(realSun)
    sunUniform.value.copy(realSun)
    scene.environmentIntensity = ((realSun.y > 0.28 ? 0.74 : 0.52) - state.night * 0.35) * (1 - overcast * 0.35)
    nightUniform.value = Math.min(1, state.night + overcast * 0.25 * (1 - state.night))
    timeUniform.value += dt
    applyNight(nightUniform.value)

    const sun = light.current
    if (sun) {
      const here = sun.target.position.copy(playerRig.position)
      here.y += reliefAt(here.x, here.z)
      sun.position.copy(here).addScaledVector(state.sunDir, SUN_DISTANCE)
      sun.color.copy(overcastTint(state.sunColor, overcast * 0.7, 0))
      // below the horizon the "sun" becomes a faint moonlight from the opposite side
      const below = state.sunDir.y < 0
      if (below) sun.position.copy(here).addScaledVector(state.sunDir, -SUN_DISTANCE).setY(here.y + 60)
      // Snap the light and its target together in the shadow camera's image plane.
      if (shadows) {
        const texel = 2 * SHADOW_EXTENT / shadowMapSize
        shadowDirection.subVectors(sun.position, here).normalize()
        shadowRight.crossVectors(sun.shadow.camera.up, shadowDirection).normalize()
        shadowUp.crossVectors(shadowDirection, shadowRight)
        const x = here.dot(shadowRight), y = here.dot(shadowUp)
        shadowRight.multiplyScalar(Math.round(x / texel) * texel - x)
        shadowUp.multiplyScalar(Math.round(y / texel) * texel - y)
        here.add(shadowRight).add(shadowUp)
        sun.position.add(shadowRight).add(shadowUp)
      }
      // Ultra redraws the shadows every other frame: the map keeps the place it was drawn from, so nothing slides.
      if (gpu.kit) {
        sun.shadow.autoUpdate = false
        shadowTurn.current = !shadowTurn.current
        if (shadowTurn.current) sun.shadow.needsUpdate = true
      }
      sun.target.updateMatrixWorld()
      // Under cloud the direct sun (and its shadows) fade; the sky dome carries the light instead.
      sun.intensity = state.sunIntensity * (1 + 0.32 * (1 - state.night)) * (1 - overcast * 0.85)
    }
    const h = hemi.current
    if (h) {
      h.color.copy(overcastTint(state.hemiSky, overcast * 0.75, overcast * 0.12))
      h.groundColor.copy(overcastTint(state.hemiGround, overcast * 0.6, overcast * 0.2))
      h.intensity = state.hemiIntensity * (.85 - .14 * (1 - state.night) * (1 - overcast)) * (1 + overcast * 0.15) + flash * 5
    }
    const far = flightRange(aerial.ready && fly.on ? fly.height : 0)
    if (camera.far !== far) {
      camera.far = far
      camera.updateProjectionMatrix()
    }
    if (scene.fog instanceof FogExp2) {
      scene.fog.color.copy(overcastTint(state.fogColor, overcast * 0.8, overcast * 0.25 + rain * 0.1))
      scene.fog.color.lerp(dayHaze,.58*(1-state.night)*(1-overcast))
      const park = 1 - 0.58 * Math.max(0, Math.min(1, (1050 - Math.hypot(playerRig.position.x + 2640, playerRig.position.z - 1100)) / 560))
      scene.fog.density = fogDensity(fogFar, (1 - 0.3 * (1 - state.night) * (1 - overcast)) * state.haze * (park + (1 - park) * rain) * (1 + overcast * 0.35 + rain * 1.6)) / (1 + 0.7 * Math.min(1, playerRig.position.y / 70)) // the air is clearer from above
      scene.fog.density = 1 / (1 / scene.fog.density + (far - 600) / (2.9 + 5 * rain))
    }
    // Keep the sky behind the distant skyline.
    const dome = gpuSky?.object ?? sky.current
    dome?.scale.setScalar(far * .75)
    sky.current?.position.copy(camera.position)
    gpuSky?.update(state.sunDir, state.rayleigh, camera.position, overcast, flash * 0.6)
    const mat = sky.current?.material as ShaderMaterial | undefined
    if (mat?.uniforms) {
      mat.uniforms.sunPosition?.value.copy(state.sunDir).multiplyScalar(450000)
      if (mat.uniforms.rayleigh) mat.uniforms.rayleigh.value = state.rayleigh
    }
  })

  return (
    <>
      <Environment files={import.meta.env.BASE_URL + 'textures/' + (daylight ? 'kloofendal_day_1k.hdr' : 'venice_sunset_1k.hdr')} environmentIntensity={0.55} />
      {gpuSky ? <primitive object={gpuSky.object} /> : <Sky ref={sky as never} distance={450} sunPosition={[85, 46, 45]} turbidity={5} rayleigh={2.2} mieCoefficient={0.005} mieDirectionalG={0.85} />}
      <hemisphereLight ref={hemi} args={['#ffe9d2', '#b08a68', 1.7]} />
      <directionalLight
        ref={light}
        color="#ffe2b8"
        intensity={2.3}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.026}
      />
    </>
  )
}
