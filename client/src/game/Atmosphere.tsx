import { Sky, Environment } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { FogExp2, Vector3, type DirectionalLight, type HemisphereLight, type Mesh, type ShaderMaterial } from 'three'
import { playerRig } from './player/rig'
import { useQualitySettings } from './quality/quality'
import { applyNight, fogDensity, nextPreset, nightUniform, normaliseHour, skyAt, timeOfDay, timeUniform } from './timeOfDay'
import { sunDirectionWorld } from './sun'
import { gpu } from './gpu/registry'

const realSun = new Vector3()

const SUN_DISTANCE = 120
const SHADOW_EXTENT = 42
/** Game hours per real second when the clock is running (a full day in ~12 minutes). */
const HOURS_PER_SECOND = 24 / 720

/**
 * Sky, exponential fog and lighting driven by the time-of-day clock. Everything is mutated in useFrame
 * (no React state): the sun follows the player so shadow resolution stays high, and the colours follow the keyframes.
 * Press T to cycle the presets (the default is "Atardecer en el Paraná"), Y to run/pause the clock.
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
    // Sky travels with the camera. The stock shader assumes the camera is at the world origin.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('vWorldPosition - cameraPos )', 'vWorldPosition - cameraPosition )')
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
          gl_FragColor = vec4(mix(retColor,dusk,evening),1.0);
        `)
    }
    material.needsUpdate = true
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat) return
      if (e.code === 'KeyT') timeOfDay.hour = nextPreset(timeOfDay.hour)
      if (e.code === 'KeyY') timeOfDay.running = !timeOfDay.running
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useFrame(({ camera }, delta) => {
    if (timeOfDay.running) timeOfDay.hour = normaliseHour(timeOfDay.hour + Math.min(delta, 0.1) * HOURS_PER_SECOND)
    const state = skyAt(timeOfDay.hour)
    // Real sun position over Rosario (sun.ts); the keyframes keep colours and light levels.
    state.sunDir.copy(sunDirectionWorld(timeOfDay.hour, realSun))
    scene.environmentIntensity = 0.42 - state.night * 0.25
    nightUniform.value = state.night
    timeUniform.value += Math.min(delta, 0.1)
    applyNight(state.night)

    const sun = light.current
    if (sun) {
      sun.target.position.copy(playerRig.position)
      sun.position.copy(playerRig.position).addScaledVector(state.sunDir, SUN_DISTANCE)
      sun.target.updateMatrixWorld()
      sun.color.copy(state.sunColor)
      // below the horizon the "sun" becomes a faint moonlight from the opposite side
      const below = state.sunDir.y < 0
      if (below) sun.position.copy(playerRig.position).addScaledVector(state.sunDir, -SUN_DISTANCE).setY(playerRig.position.y + 60)
      sun.intensity = state.sunIntensity
    }
    const h = hemi.current
    if (h) {
      h.color.copy(state.hemiSky)
      h.groundColor.copy(state.hemiGround)
      h.intensity = state.hemiIntensity * 1.18
    }
    if (scene.fog instanceof FogExp2) {
      scene.fog.color.copy(state.fogColor)
      scene.fog.density = fogDensity(fogFar, state.haze * (1 - .31 * Math.max(0, 1 - Math.hypot(playerRig.position.x + 2640, playerRig.position.z - 1100) / 900)))
    }
    // The sky box (450 m) must travel with the camera: the city spans kilometres around the origin.
    sky.current?.position.copy(camera.position)
    gpuSky?.update(state.sunDir, state.rayleigh, camera.position)
    const mat = sky.current?.material as ShaderMaterial | undefined
    if (mat?.uniforms) {
      mat.uniforms.sunPosition?.value.copy(state.sunDir).multiplyScalar(450000)
      if (mat.uniforms.rayleigh) mat.uniforms.rayleigh.value = state.rayleigh
    }
  })

  return (
    <>
      <Environment files={import.meta.env.BASE_URL + 'textures/venice_sunset_1k.hdr'} environmentIntensity={0.55} />
      {gpuSky ? <primitive object={gpuSky.object} /> : <Sky ref={sky as never} distance={450} sunPosition={[85, 46, 45]} turbidity={10} rayleigh={2.2} mieCoefficient={0.01} mieDirectionalG={0.85} />}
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
