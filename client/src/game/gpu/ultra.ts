import { Vector3, type MeshStandardMaterial, type Texture } from 'three'
import { MeshStandardNodeMaterial, WebGPURenderer } from 'three/webgpu'
import {
  Fn,
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  cos,
  dot,
  exp,
  materialColor,
  float,
  floor,
  fract,
  fwidth,
  log2,
  max,
  min,
  mix,
  mrt,
  normalView,
  normalWorldGeometry,
  normalize,
  packNormalToRGB,
  diffuseColor,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  step,
  texture,
  time,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
  wgslFn,
} from 'three/tsl'
import { SkyMesh } from 'three/addons/objects/SkyMesh.js'
import { flatPosition, groundSlope } from './reliefNodes'
import { UltraEffects } from './UltraEffects'
import { nightUniform, sunUniform } from '../timeOfDay'
import { FACADE_GLSL, MEAN_CONCRETE, MEAN_PLASTER, toWgsl } from '../realWorld/facadeShader'
import { wetUniform } from '../weather/weather'
import { weatherNoise } from '../skyClouds'
import { citizen } from './citizenNodes'
import { keepStill } from './frugal'
import { packTextures } from './pack'
import { detail } from './detail'
import type { FacadeInputs, GpuKit, GpuSky, TriplanarTextures } from './registry'

/* eslint-disable @typescript-eslint/no-explicit-any -- TSL's typings are looser than its runtime; nodes are composed as `any`. */
type N = any

/** World-space normal turned into the view-space normal a node material's `normalNode` expects. */
const toView = (n: N): N => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize()
const lum = (c: N): N => dot(c, vec3(0.2126, 0.7152, 0.0722))
/** Night factor (0 day … 1 night), read from the WebGL-side uniform once per frame. */
const night = uniform(0).onFrameUpdate(() => nightUniform.value)
/** Street wetness (0 dry … 1 soaked) from the live Rosario weather. */
const wet = uniform(0).onFrameUpdate(() => wetUniform.value)
const roadNoise = weatherNoise()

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
  const p = flatPosition
  const n = normalWorldGeometry
  const isGround = (): boolean => 'RELIEF_GROUND' in ((m as unknown as MeshStandardMaterial).defines ?? {})
  const tilt = groundSlope(o.level, isGround)
  const scale = float(1 / o.tileSize)
  const w = Fn(() => {
    const a = pow(abs(n), vec3(6))
    return a.div(a.x.add(a.y).add(a.z).add(1e-5))
  })().toVar()
  const tri = (map: Texture): N =>
    texture(map, p.zy.mul(scale)).bias(detail).mul(w.x).add(texture(map, p.xz.mul(scale)).bias(detail).mul(w.y)).add(texture(map, p.xy.mul(scale)).bias(detail).mul(w.z))
  // Road and bridge decks use the same two projections for colour, grain and normals.
  const road = o.reflect > 0
  const uvA: N = p.xz.mul(scale)
  const uvB: N = vec2(dot(uvA,vec2(.79,-.61)),dot(uvA,vec2(.61,.79))).mul(.73)
  const noise = (freq: number): N => texture(roadNoise,p.xz.mul(freq/256)).r
  const patch = noise(.24)
  const weight = smoothstep(.28,.71,patch)
  const pavement = (map: Texture): N => mix(texture(map,uvA).bias(detail),texture(map,uvB).bias(detail),weight)
  const basin = noise(.53).mul(.66).add(noise(2.12).mul(.34))
  const pooled: N = wet.mul(smoothstep(float(.79).sub(wet.mul(.37)),float(.87).sub(wet.mul(.37)),basin))
  const soak: N = road ? wet.mul(.46).add(pooled.mul(.54)) : float(0)
  m.colorNode = Fn(() => {
    const c = road ? pavement(t.diff).rgb.mul(vec3(.86,.94,1.03)).mul(o.brightness)
      .mul(patch.mul(.34).add(.83)).mul(soak.mul(.46).oneMinus()) : tri(t.diff).rgb.mul(o.brightness)
    // Nobody paves a ravine: bare ground greens over where it gets steep.
    return vec4(isGround() ? mix(c, vec3(0.16, 0.21, 0.075).mul(dot(c, vec3(0.33)).mul(2.2).add(0.7)), smoothstep(0.09, 0.22, tilt.length())) : c, 1)
  })()
  // Floodlit monuments: the same wash as in triplanar.ts.
  if (o.flood > 0) {
    const paint: N = o.vertexColors ? attribute('color', 'vec3') : vec3(1)
    const rise = exp(p.y.max(0).div(-14)).mul(0.75).add(0.25)
    m.emissiveNode = tri(t.diff).rgb.mul(o.brightness).mul(paint).mul(materialColor).mul(vec3(1, 0.78, 0.5)).mul(night.mul(o.flood)).mul(rise).mul(abs(n.y).mul(0.7).oneMinus())
  }
  m.roughnessNode = o.matte ? float(0.97) : mix(clamp(float(o.roughness).mul((road ? pavement(t.rough) : tri(t.rough)).g), 0.32, 1), 0.09, soak)
  m.normalNode = Fn(() => {
    if (road) {
      const a = texture(t.nor,uvA).xy.mul(2).sub(1)
      const b = texture(t.nor,uvB).xy.mul(2).sub(1)
      const slope = mix(a,vec2(dot(b,vec2(.79,.61)),dot(b,vec2(-.61,.79))),weight)
        .mul(o.normalStrength).mul(pooled.mul(.94).oneMinus()).sub(tilt)
      return toView(normalize(vec3(slope.x,1,slope.y)))
    }
    const wn = normalize(n)
    const k = vec2(o.normalStrength, o.normalStrength)
    const tx = texture(t.nor, p.zy.mul(scale)).xyz.mul(2).sub(1)
    const ty = texture(t.nor, p.xz.mul(scale)).xyz.mul(2).sub(1)
    const tz = texture(t.nor, p.xy.mul(scale)).xyz.mul(2).sub(1)
    const bx = vec3(tx.xy.mul(k).add(wn.zy), abs(tx.z).mul(wn.x))
    const by = vec3(ty.xy.mul(k).add(wn.xz), abs(ty.z).mul(wn.y))
    const bz = vec3(tz.xy.mul(k).add(wn.xy), abs(tz.z).mul(wn.z))
    const pn = normalize(bx.zyx.mul(w.x).add(by.xzy.mul(w.y)).add(bz.xyz.mul(w.z)))
    return toView(normalize(pn.sub(vec3(tilt.x, 0, tilt.y).mul(pn.y))))
  })()
  // Dry asphalt barely glints; wet asphalt mirrors shop windows, lamps and tail lights.
  if (road) m.mrtNode = reflectivity(float(o.reflect).mul(soak.mul(2.4).add(0.18)), mix(0.32, 0.08, soak))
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

/** Direction to the real sun, read from the WebGL-side uniform once per frame. */
const sunward = uniform(new Vector3(0, 1, 0)).onFrameUpdate(() => sunUniform.value)
const facadeBay: N = wgslFn(toWgsl(FACADE_GLSL))

/** Twin of `patchFacade` (realWorld/facades.ts); the openings come from the same source, compiled to WGSL. */
function facade(base: MeshStandardMaterial, f: FacadeInputs): MeshStandardMaterial {
  const m = new MeshStandardNodeMaterial({ roughness: base.roughness, metalness: 0 })
  const fin = f.finishes
  const panel = uv()
  const info = attribute('aBay', 'vec4')
  const code = floor(info.y.add(0.5)).toVar()
  const finish = floor(code.div(16)).mod(4).toVar()
  const party = step(abs(code.mod(16).sub(7)), 0.5).toVar()
  const facN = normalize(normalWorldGeometry).toVar()
  const level = step(0.5, abs(facN.y)).toVar()
  const facT = normalize(mix(vec3(facN.z, 0, facN.x.negate()), vec3(1, 0, 0), level)).toVar()
  const facB = mix(vec3(0, 1, 0), vec3(0, 0, -1), level).toVar()
  const facUv = vec2(dot(flatPosition, facT), dot(flatPosition, facB)).toVar()
  const eye = positionWorld.sub(cameraPosition).toVar()
  const deep = max(dot(eye, facN).negate(), 0.02)
  const ray = vec3(clamp(vec2(dot(eye, facT), eye.y).div(deep), vec2(-9, -9), vec2(9, 9)), 1)
  const px = max(fwidth(panel), vec2(0.0015)).toVar()
  const sun = vec3(dot(sunward, facT), sunward.y, dot(sunward, facN))
  const bay = facadeBay({ p: panel, size: info.zw, code, id: info.x, night, ray, px, sun }).toVar()
  const [opening, light, surface, extra] = [0, 1, 2, 3].map((i) => bay.element(i)) as [N, N, N, N]
  const wall = opening.a.oneMinus().toVar()

  const tintSrc = vertexColor().rgb
  const shade = max(tintSrc.r, max(tintSrc.g, tintSrc.b)).toVar()
  const tint = tintSrc.div(max(shade, 0.05))
  const cast = (at: N): N => lum(texture(fin.fCoD, at).rgb).div(MEAN_CONCRETE)
  const joint = (x: N, gap: number, w: N): N => clamp(float(gap / 2).sub(abs(x)).div(w).add(0.5), 0, 1).mul(min(1, float(gap).div(w)))
  const joints = (at: N, cellX: number, cellY: number, gap: number): N =>
    max(joint(fract(at.x.div(cellX)).mul(cellX).sub(cellX / 2), gap, px.x), joint(fract(at.y.div(cellY)).mul(cellY).sub(cellY / 2), gap, px.y))
  const hash = (n: N): N => fract(sin(n.mul(12.9898)).mul(43758.5453))
  const dirt = cast(facUv.div(vec2(4, 23))).toVar()
  const noise = (at: N): N => {
    const u = fract(at).mul(fract(at)).mul(vec2(3, 3).sub(fract(at).mul(2)))
    const n = floor(at.x).add(floor(at.y).mul(57))
    return mix(mix(hash(n), hash(n.add(1)), u.x), mix(hash(n.add(57)), hash(n.add(58)), u.x), u.y)
  }
  const blot = noise(facUv.mul(vec2(0.34, 0.27))).mul(0.65).add(noise(facUv.mul(vec2(1.3, 0.9))).mul(0.35)).toVar()
  const bare = texture(fin.fBrD, facUv.div(2.2)).rgb.toVar()
  const height = flatPosition.y
  const plinth = step(0.5, finish).oneMinus().mul(level.oneMinus()).mul(party.oneMinus()).mul(smoothstep(0.86, 0.9, height).oneMinus()).toVar()
  const plaster = tintSrc.mul(0.78).mul(clamp(lum(texture(fin.fPlD, facUv.div(3)).rgb).div(MEAN_PLASTER), 0.78, 1.2)).mul(mix(float(1), clamp(dirt, 0.7, 1.06), party.mul(0.35).add(0.3)))
  const brick = bare.mul(mix(vec3(1), tint, 0.18)).mul(shade.mul(1.35))
  const concrete = vec3(clamp(cast(facUv.div(3.2)).mul(0.4).add(0.6), 0.88, 1.1).mul(0.4)).mul(mix(vec3(1), tint, 0.3)).mul(clamp(dirt, 0.9, 1.05)).mul(shade).mul(joints(facUv, 2.44, 1.22, 0.02).mul(0.16).oneMinus())
  const lay = hash(floor(facUv.x.div(0.9)).add(floor(facUv.y.div(0.6)).mul(57)))
  const slabs = vec3(clamp(cast(facUv.div(1.1)), 0.84, 1.16)).mul(mix(vec3(0.2, 0.195, 0.19), vec3(0.36, 0.33, 0.29), step(0.5, hash(floor(tint.b.mul(91)))))).mul(lay.mul(0.2).add(0.9)).mul(joints(facUv, 0.9, 0.6, 0.022).mul(0.5).oneMinus())
  const finished = select(finish.lessThan(0.5), plaster, select(finish.lessThan(1.5), brick, select(finish.lessThan(2.5), concrete, slabs))).toVar()
  const worn = mix(vec3(lum(finished)).mul(vec3(0.9, 0.87, 0.82)), bare.mul(0.95), smoothstep(0.03, 0.05, blot.mul(clamp(dirt, 0.4, 1.6).mul(0.25).add(0.75)).sub(0.72))).mul(clamp(dirt, 0.72, 1.08))
  const stone = vec3(clamp(cast(facUv.div(1.4)), 0.84, 1.16).mul(0.27)).mul(vec3(1, 0.97, 0.93))
  const masonry = mix(mix(finished, worn, party.mul(0.85)), stone, plinth)
    .mul(blot.mul(0.22).add(0.86))
    .mul(exp(max(height, 0).mul(-2.2)).mul(0.28).oneMinus())
    .mul(surface.w)
  const board = texture(f.signs, extra.xy).level(max(0, log2(px.x.mul(f.signTexels)))).rgb.toVar()
  m.colorNode = vec4(mix(mix(opening.rgb, board, extra.z), masonry, wall), 1)
  m.roughnessNode = mix(surface.z, float(base.roughness), wall)
  m.normalNode = Fn(() => {
    const unpack = (map: Texture, scale: number): N => texture(map, facUv.div(scale)).xyz.mul(2).sub(1)
    const nm: N = select(
      plinth.greaterThan(0.5),
      unpack(fin.fCoN, 1.4).mul(vec3(0.22, 0.22, 1)),
      select(finish.lessThan(0.5), unpack(fin.fPlN, 3), select(finish.lessThan(1.5), unpack(fin.fBrN, 2.2).mul(vec3(1.6, 1.6, 1)), unpack(fin.fCoN, 3.2).mul(vec3(0.22, 0.22, 1)))),
    )
    const n = mix(vec3(surface.xy, 1), nm, wall)
    return toView(normalize(facT.mul(n.x).add(facB.mul(n.y)).add(facN.mul(max(n.z, 0.2)))))
  })()
  m.emissiveNode = light.rgb.add(board.mul(extra.z).mul(night).mul(0.55))
  m.mrtNode = reflectivity(light.a.mul(0.5), 0.08)
  return m as unknown as MeshStandardMaterial
}

// --- Sky --------------------------------------------------------------------------------------------------------------

function sky(): GpuSky {
  const mesh = new SkyMesh()
  mesh.scale.setScalar(450)
  mesh.renderOrder = -1100
  mesh.material.userData.noRelief = true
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

/** Development with `?gputime`: the renderer keeps how long the graphics card takes over each pass. */
const MEASURE = import.meta.env.DEV && new URLSearchParams(window.location.search).has('gputime')

async function createRenderer(props: Record<string, unknown>): Promise<unknown> {
  const renderer = new WebGPURenderer({ ...props, antialias: false, trackTimestamp: MEASURE } as never)
  await renderer.init()
  if (!(MEASURE && location.search.includes('nokeep'))) keepStill(renderer)
  packTextures(renderer)
  return renderer
}

export const kit: GpuKit = { createRenderer, Effects: UltraEffects, sky, triplanar, water, facade, citizen }
