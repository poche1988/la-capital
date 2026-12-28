import { Color, type DataTexture, type MeshStandardMaterial, type Texture } from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { Fn, abs, attribute, cos, float, fract, fwidth, int, ivec2, mat4, max, min, mix, normalGeometry, normalLocal, positionGeometry, select, sin, smoothstep, texture, textureLoad, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { DYE, KIT } from '../player/clubKit'
import { BONE_TEXELS, CLOTH_GAIN, CUT, HAIR_GAIN, type Dyes } from '../people/citizenMaterial'

/** WebGPU twin of people/citizenMaterial.ts. */

/* eslint-disable @typescript-eslint/no-explicit-any -- TSL's typings are looser than its runtime; nodes are composed as `any`. */
type N = any

/** The same drawing as CLOTH_GLSL (player/clubKit.ts). */
const dye = (hex: string): N => vec3(...(new Color(hex).toArray() as [number, number, number]))
const worn = (c: N, hex: string): N => c.distance(dye(hex)).lessThan(0.004)
const isHood = (c: N): N => worn(c, KIT.fiebre.hood).or(worn(c, KIT.guerreros.hood))
function clubCloth(c: N, p: N): N {
  const red = worn(c, KIT.fiebre.shirt).or(worn(c, KIT.fiebre.hood))
  const club = red.or(worn(c, KIT.guerreros.shirt)).or(worn(c, KIT.guerreros.hood))
  const w = max(fwidth(p.x), 0.0005)
  const [a, b] = [select(red, dye(DYE.red), dye(DYE.blue)), select(red, dye(DYE.black), dye(DYE.yellow))]
  const edge = (v: N): N => smoothstep(w.negate(), w, v)
  const band = abs(fract(p.x.div(0.13).add(0.25)).sub(0.5)).mul(0.13).sub(0.0325)
  const shirt = select(red, mix(b, a, edge(p.x)), mix(b, a, edge(band)))
  const chest = edge(float(0.045).sub(abs(p.y.sub(1.19))))
  const hood = mix(select(red, dye(DYE.black), dye(DYE.navy)), select(red, a, b), chest)
  const q = p.xy.sub(vec2(0.085, 1.33)).div(0.05)
  const side = select(q.y.greaterThan(0), float(0.85), max(float(1).sub(q.y.mul(q.y).div(1.44)), 0).sqrt().mul(0.85))
  const crest = p.z.greaterThan(0).and(abs(q.x).lessThan(side)).and(q.y.lessThan(1)).and(q.y.greaterThan(-1.2))
  const rim = abs(q.x).greaterThan(side.sub(0.2)).or(q.y.greaterThan(0.8))
  const shield = select(rim, dye(DYE.white), select(q.x.mul(q.y.sub(0.1)).greaterThan(0), a, b))
  return select(club, select(crest, shield, select(isHood(c), hood, shirt)), c)
}

/** Figures of the same neighbour share a material (one pipeline) and bring their dyes in `userData`. */
const shared = new Map<Texture | null, MeshStandardMaterial>()

export function citizen(base: MeshStandardMaterial, poses: DataTexture | null): MeshStandardMaterial {
  const known = poses ? undefined : shared.get(base.map)
  if (known) return known
  const m = new MeshStandardNodeMaterial()
  m.normalMap = base.normalMap
  m.side = base.side
  m.alphaTest = CUT
  const place: N = attribute('iPlace', 'vec4')
  const form: N = attribute('iForm', 'vec4')
  const upper: N = attribute('iTop', 'vec4')
  if (poses) {
    const bones: N = attribute('skinIndex', 'vec4')
    const weights: N = attribute('skinWeight', 'vec4')
    const bone = (index: N, row: N): N => {
      const at = ivec2(int(index).mul(BONE_TEXELS), int(row.add(0.5))).toVar()
      const [a, b, c] = [0, 1, 2].map((i) => textureLoad(poses, at.add(ivec2(i, 0))).toVar()) as [N, N, N]
      return mat4(vec4(a.x, b.x, c.x, 0), vec4(a.y, b.y, c.y, 0), vec4(a.z, b.z, c.z, 0), vec4(a.w, b.w, c.w, 1))
    }
    const at = (p: N, row: N): N =>
      bone(bones.x, row).mul(p).mul(weights.x).add(bone(bones.y, row).mul(p).mul(weights.y)).add(bone(bones.z, row).mul(p).mul(weights.z)).add(bone(bones.w, row).mul(p).mul(weights.w))
    const faced = (v: N): N => {
      const [s, c]: [N, N] = [sin(place.w), cos(place.w)]
      return vec3(c.mul(v.x).add(s.mul(v.z)), v.y, c.mul(v.z).sub(s.mul(v.x)))
    }
    m.positionNode = Fn(() => {
      const blend = (p: N): N => mix(at(p, form.z), at(p, form.w), upper.w)
      normalLocal.assign(faced(blend(vec4(normalGeometry, 0)).xyz.div(form.xyx)).normalize())
      return faced(blend(vec4(positionGeometry, 1)).xyz.mul(form.xyx)).add(place.xyz)
    })()
  }
  const mine = (key: keyof Dyes): N => uniform(new Color()).onObjectUpdate(({ object }) => (object?.userData.dyes as Dyes | undefined)?.[key] ?? new Color())
  const [top, legs, hair]: [N, N, N] = poses ? [upper.rgb, attribute('iLegs', 'vec3'), attribute('iHair', 'vec3')] : [mine('top'), mine('legs'), mine('hair')]
  const paint: N = attribute('color', 'vec4')
  const p: N = varying(positionGeometry)
  m.colorNode = Fn(() => {
    const photo: N = texture(base.map!, uv()).toVar()
    const cloth: N = clubCloth(top, p).toVar()
    const weave = min(photo.rgb.mul(CLOTH_GAIN), vec3(1)).toVar()
    const c: N = mix(mix(mix(photo.rgb, weave.mul(cloth), paint.r), weave.mul(legs), paint.g), photo.rgb.mul(HAIR_GAIN).mul(hair), paint.b).toVar()
    // The sleeves of a hooded top reach the wrists.
    const out = abs(p.x)
    const sleeve = paint.r.add(paint.g).add(paint.b).lessThan(0.5).and(out.greaterThan(0.3)).and(out.lessThan(0.72)).and(isHood(top))
    return vec4(select(sleeve, cloth.mul(0.75), c), photo.a)
  })()
  m.roughnessNode = paint.a
  const done = m as unknown as MeshStandardMaterial
  if (!poses) shared.set(base.map, done)
  return done
}
