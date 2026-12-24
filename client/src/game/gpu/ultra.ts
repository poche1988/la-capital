import { Color as ColorClass, DoubleSide, type Color, type MeshStandardMaterial, type Texture, type Vector3 } from 'three'
import { MeshLambertNodeMaterial, MeshStandardNodeMaterial, WebGPURenderer } from 'three/webgpu'
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  cos,
  dot,
  faceDirection,
  float,
  floor,
  fract,
  max,
  mix,
  mrt,
  normalView,
  normalWorldGeometry,
  normalize,
  packNormalToRGB,
  diffuseColor,
  positionLocal,
  positionView,
  positionWorld,
  pow,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  step,
  texture,
  time,
  uniform,
  uv,
  varyingProperty,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl'
import { SkyMesh } from 'three/addons/objects/SkyMesh.js'
import { UltraEffects } from './UltraEffects'
import { nightUniform } from '../timeOfDay'
import { wetUniform } from '../weather/weather'
import type { BranchOptions, FacadeInputs, GpuKit, GpuSky, TriplanarTextures } from './registry'

/* eslint-disable @typescript-eslint/no-explicit-any -- TSL's typings are looser than its runtime; nodes are composed as `any`. */
type N = any

/** World-space normal turned into the view-space normal a node material's `normalNode` expects. */
const WHITE = new ColorClass(1, 1, 1)
const toView = (n: N): N => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize()
const lum = (c: N): N => dot(c, vec3(0.2126, 0.7152, 0.0722))
/** Night factor (0 day … 1 night), read from the WebGL-side uniform once per frame. */
const night = uniform(0).onFrameUpdate(() => nightUniform.value)
/** Street wetness (0 dry … 1 soaked) from the live Rosario weather. */
const wet = uniform(0).onFrameUpdate(() => wetUniform.value)

/**
 * Screen-space reflectivity for the SSR pass. WebGPU allows 32 bytes of colour attachments per pixel, so it rides in the
 * alpha channels: strength in the normal attachment, roughness in the albedo attachment. The default strength is the
 * PBR metalness, so plain surfaces stay out of the reflection pass.
 */
function gBuffer(strength: N, rough: N): N {
  return mrt({ normal: vec4(packNormalToRGB(normalView), strength), diffuseColor: vec4(diffuseColor.rgb, rough) })
}
const reflectivity = gBuffer

// --- Materials ---------------------------------------------------------------------------------------------------------

function triplanar(o: Parameters<GpuKit['triplanar']>[0], t: TriplanarTextures): MeshStandardMaterial {
  const m = new MeshStandardNodeMaterial({ roughness: o.roughness, metalness: 0, vertexColors: o.vertexColors })
  const p = positionWorld
  const n = normalWorldGeometry
  const scale = float(1 / o.tileSize)
  const w = Fn(() => {
    const a = pow(abs(n), vec3(6))
    return a.div(a.x.add(a.y).add(a.z).add(1e-5))
  })().toVar()
  const tri = (map: Texture): N =>
    texture(map, p.zy.mul(scale)).mul(w.x).add(texture(map, p.xz.mul(scale)).mul(w.y)).add(texture(map, p.xy.mul(scale)).mul(w.z))
  // Reflective ground (asphalt) darkens and turns glossy when the street is wet.
  const soak = o.reflect > 0 ? wet : float(0)
  m.colorNode = vec4(tri(t.diff).rgb.mul(o.brightness).mul(soak.mul(0.35).oneMinus()), 1)
  m.roughnessNode = mix(clamp(float(o.roughness).mul(tri(t.rough).g), 0.32, 1), 0.1, soak.mul(0.85))
  m.normalNode = Fn(() => {
    const wn = normalize(n)
    const k = vec2(o.normalStrength, o.normalStrength)
    const tx = texture(t.nor, p.zy.mul(scale)).xyz.mul(2).sub(1)
    const ty = texture(t.nor, p.xz.mul(scale)).xyz.mul(2).sub(1)
    const tz = texture(t.nor, p.xy.mul(scale)).xyz.mul(2).sub(1)
    const bx = vec3(tx.xy.mul(k).add(wn.zy), abs(tx.z).mul(wn.x))
    const by = vec3(ty.xy.mul(k).add(wn.xz), abs(ty.z).mul(wn.y))
    const bz = vec3(tz.xy.mul(k).add(wn.xy), abs(tz.z).mul(wn.z))
    const pn = normalize(bx.zyx.mul(w.x).add(by.xzy.mul(w.y)).add(bz.xyz.mul(w.z)))
    return toView(pn)
  })()
  // Dry asphalt barely glints; wet asphalt mirrors shop windows, lamps and tail lights.
  if (o.reflect > 0) m.mrtNode = reflectivity(float(o.reflect).mul(wet.mul(2.4).add(0.18)), mix(0.32, 0.08, wet))
  return m as unknown as MeshStandardMaterial
}

function water(park: boolean, base: MeshStandardMaterial): MeshStandardMaterial {
  const m = new MeshStandardNodeMaterial()
  m.color.copy(base.color)
  m.roughness = base.roughness
  m.metalness = base.metalness
  m.side = base.side
  m.transparent = base.transparent
  m.opacity = base.opacity
  m.normalNode = Fn(() => {
    const p = positionWorld.xz.toVar()
    const t = time
    p.addAssign(sin(p.yx.mul(vec2(0.73, 0.47)).add(t.mul(0.29))).mul(0.42).add(sin(p.yx.mul(vec2(2.1, 1.7)).sub(t.mul(0.43))).mul(0.13)))
    const wave = (dx: number, dz: number, k: number, a: number, speed: number): N => {
      const d = vec2(dx, dz).normalize()
      return d.mul(k * a).mul(cos(dot(d, p).mul(k).add(t.mul(speed))))
    }
    const s = wave(1, 0.35, 0.21, 0.16, 1.1)
      .add(wave(-0.4, 1, 0.47, 0.07, 1.7))
      .add(wave(0.8, -0.6, 1.13, 0.03, 2.6))
      .add(wave(-0.9, -0.2, 2.7, 0.012, 3.9))
      .add(vec2(sin(dot(p, vec2(7.2, 4.1)).add(t.mul(2.9))), cos(dot(p, vec2(-3.1, 9.5)).sub(t.mul(3.1)))).mul(0.017))
    return toView(normalize(vec3(s.x.negate(), 1, s.y.negate())))
  })()
  m.mrtNode = reflectivity(park ? 0.55 : 0.9, 0.03)
  return m as unknown as MeshStandardMaterial
}

function facade(base: MeshStandardMaterial, f: FacadeInputs): MeshStandardMaterial {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: base.roughness, metalness: 0 })
  const fin = f.finishes
  const vUv = uv()
  const bay = attribute('aBay', 'float')
  const mask = texture(f.mask, vUv).toVar()
  const wall = mask.g
  const finish = floor(bay.div(f.stride).add(0.01)).toVar()
  const facN = normalWorldGeometry
  const facT = normalize(vec3(facN.z.negate(), 0, facN.x).add(vec3(1e-5, 0, 0))).toVar()
  const height = positionLocal.y
  const facUv = vec2(dot(positionWorld.xz, facT.xz), height).toVar()
  const sampled = texture(f.atlas, vUv)
  const tintSrc = vertexColor().rgb
  const albedo = sampled.rgb.mul(tintSrc).toVar()
  const shade = clamp(lum(sampled.rgb).div(0.86), 0.4, 1.15)
  const tint = tintSrc.div(max(max(tintSrc.r, max(tintSrc.g, tintSrc.b)), 0.05))
  const meanCo = max(lum(texture(fin.fCoD, vec2(0.5)).level(float(12)).rgb), 0.05)
  const meanPl = max(lum(texture(fin.fPlD, vec2(0.5)).level(float(12)).rgb), 0.05)
  const dirt = lum(texture(fin.fCoD, facUv.div(vec2(4, 23))).rgb).div(meanCo)
  const plinth = step(0.5, finish).oneMinus().mul(smoothstep(0.86, 0.9, height).oneMinus())
  const plaster = albedo.mul(clamp(lum(texture(fin.fPlD, facUv.div(3)).rgb).div(meanPl), 0.7, 1.3)).mul(mix(1, clamp(dirt, 0.62, 1.08), 0.55))
  const brick = texture(fin.fBrD, facUv.div(2.2)).rgb.mul(mix(vec3(1), tint, 0.18)).mul(shade.mul(1.35))
  const concrete = vec3(lum(texture(fin.fCoD, facUv.div(3.2)).rgb)).mul(mix(vec3(1), tint, 0.3)).mul(shade.mul(1.9)).mul(clamp(dirt, 0.75, 1.1))
  const finishCol = select(finish.lessThan(0.5), plaster, select(finish.lessThan(1.5), brick, concrete))
  const stone = vec3(lum(texture(fin.fCoD, facUv.div(1.4)).rgb)).mul(vec3(0.62, 0.6, 0.58))
  m.colorNode = vec4(mix(albedo, mix(finishCol, stone, plinth), wall), 1)

  const glass = smoothstep(0.08, 0.6, mask.r)
  m.roughnessNode = mix(float(base.roughness), 0.16, glass)
  m.normalNode = Fn(() => {
    const unpack = (map: Texture, scale: number): N => texture(map, facUv.div(scale)).xyz.mul(2).sub(1)
    const nm: N = select(
      plinth.greaterThan(0.5),
      unpack(fin.fCoN, 1.4),
      select(finish.lessThan(0.5), unpack(fin.fPlN, 3), select(finish.lessThan(1.5), unpack(fin.fBrN, 2.2).mul(vec3(1.6, 1.6, 1)), unpack(fin.fCoN, 3.2))),
    )
    const worldN = normalize(facT.mul(nm.x).add(vec3(0, 1, 0).mul(nm.y)).add(facN.mul(max(nm.z, 0.2))))
    return normalize(mix(normalView, toView(worldN).mul(faceDirection), wall))
  })()

  const rnd = fract(sin(bay.mod(f.stride).mul(12.9898)).mul(43758.5453))
  const lit = step(0.5, rnd).mul(night)
  const warmCool = mix(vec3(1, 0.72, 0.38), vec3(0.62, 0.78, 1), step(0.82, fract(rnd.mul(7.31))))
  m.emissiveNode = mask.r.mul(vec3(1, 0.88, 0.66)).mul(warmCool).mul(lit.mul(1.25))
  m.mrtNode = reflectivity(glass.mul(0.5), 0.08)
  return m as unknown as MeshStandardMaterial
}

/**
 * Shirt and trouser bands of the walker atlas take the outfit colour. Rigs share one material (one pipeline) and read
 * their colour from `userData.walkerShirt` per object; crowds use the instance colour. Node materials multiply the
 * instance colour into the whole albedo, so in crowds the other bands divide it back out.
 */
const sharedRigs = new Map<Texture | null, MeshStandardMaterial>()

function walker(base: MeshStandardMaterial, shirt?: Color): MeshStandardMaterial {
  const cached = shirt ? sharedRigs.get(base.map) : undefined
  if (cached) return cached
  const m = new MeshStandardNodeMaterial()
  m.map = base.map
  m.color.copy(base.color)
  m.roughness = base.roughness
  m.metalness = base.metalness
  m.normalMap = base.normalMap
  if (base.map) {
    const u: N = uv()
    const band = u.x.lessThan(0.167).or(u.x.greaterThan(0.333).and(u.x.lessThan(0.5)).and(u.y.greaterThan(0.2)))
    const albedo = texture(base.map, u).rgb.mul(uniform(m.color))
    const shade = albedo.r.mul(0.4).add(0.77)
    const instance: N = varyingProperty('vec3', 'vInstanceColor')
    const outfit = uniform(new ColorClass()).onObjectUpdate(({ object }) => (object?.userData.walkerShirt as Color | undefined) ?? WHITE)
    m.colorNode = shirt
      ? vec4(select(band, outfit.mul(shade), albedo), 1)
      : vec4(select(band, vec3(shade), albedo.div(max(instance, vec3(0.02)))), 1)
  }
  if (shirt) sharedRigs.set(base.map, m as unknown as MeshStandardMaterial)
  return m as unknown as MeshStandardMaterial
}

/** Camera-side branches dissolve through screen-door dithering (the shadow pass sees them from far away). */
function branches(o: BranchOptions) {
  const m = new MeshLambertNodeMaterial({ vertexColors: o.vertexColors ?? false })
  if (o.map) m.map = o.map
  if (o.alphaTest !== undefined) m.alphaTest = o.alphaTest
  if (o.side !== undefined) m.side = o.side
  const coverage = smoothstep(1.3, 2.6, positionView.z.negate())
  const dither = fract(dot(floor(screenCoordinate.xy), vec2(0.75487766, 0.56984029)))
  m.maskNode = coverage.greaterThanEqual(dither)
  return m
}

// --- Sky --------------------------------------------------------------------------------------------------------------

function sky(): GpuSky {
  const mesh = new SkyMesh()
  mesh.scale.setScalar(450)
  mesh.renderOrder = -1100
  mesh.frustumCulled = false
  mesh.turbidity.value = 10
  mesh.mieCoefficient.value = 0.01
  mesh.mieDirectionalG.value = 0.85
  mesh.cloudCoverage.value = 0.32
  mesh.cloudDensity.value = 0.35
  const overcast = uniform(0)
  const flash = uniform(0)
  const stock = mesh.material.colorNode as N
  // Same golden-hour grade as the WebGL sky (Atmosphere.tsx), blended over the physical sky towards dusk.
  mesh.material.colorNode = Fn(() => {
    const direction = normalize(positionWorld.sub(cameraPosition))
    const sun = normalize(mesh.sunPosition)
    const elevation = max(direction.y, 0)
    const evening = smoothstep(0.12, 0.45, sun.y).oneMinus()
    const midnight = smoothstep(-0.27, 0.05, sun.y).oneMinus()
    const facing = max(0, dot(direction, sun))
    const horizon = mix(vec3(0.94, 0.32, 0.26), vec3(2.1, 0.68, 0.19), pow(facing, 4))
    const twilight = mix(mix(horizon, vec3(0.36, 0.108, 0.255), smoothstep(0, 0.36, elevation)), vec3(0.052, 0.055, 0.18), smoothstep(0.25, 0.88, elevation))
      .add(vec3(1.4, 0.53, 0.16).mul(pow(facing, 80)))
      .add(vec3(6, 3.5, 1.3).mul(smoothstep(0.99955, 0.9997, facing)))
    const deep = mix(vec3(0.045, 0.046, 0.12), vec3(0.004, 0.007, 0.03), smoothstep(0, 0.52, elevation))
    const dusk = mix(twilight, deep, midnight)
    const graded = mix(stock.rgb, dusk, evening)
    const l = lum(graded)
    const cloudy = vec3(l.mul(0.96), l, l.mul(1.08)).mul(overcast.mul(0.45).oneMinus()).add(vec3(0.025, 0.027, 0.03).mul(overcast))
    return vec4(mix(graded, cloudy, overcast.mul(0.88)).add(vec3(0.75, 0.8, 1).mul(flash)), 1)
  })()
  return {
    object: mesh,
    update(sunDir: Vector3, rayleigh: number, cam: Vector3, grey: number, bolt: number) {
      overcast.value = grey
      flash.value = bolt
      mesh.cloudCoverage.value = 0.2 + grey * 0.75
      mesh.cloudDensity.value = 0.3 + grey * 0.6
      mesh.position.copy(cam)
      mesh.sunPosition.value.copy(sunDir).multiplyScalar(450000)
      mesh.rayleigh.value = rayleigh
    },
  }
}

async function createRenderer(props: Record<string, unknown>): Promise<unknown> {
  const renderer = new WebGPURenderer({ ...props, antialias: false } as never)
  await renderer.init()
  return renderer
}

export const kit: GpuKit = { createRenderer, Effects: UltraEffects, sky, triplanar, water, facade, walker, branches }
