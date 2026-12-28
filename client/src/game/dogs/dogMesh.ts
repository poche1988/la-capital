import { BufferGeometry, Float32BufferAttribute, Matrix4, SphereGeometry, Vector3 } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Breed } from './breeds'

/**
 * Dogs built from smooth sections, no files: trunk, head, two-part legs and tail, each about its own joint, so that they
 * can be drawn as instances and moved like limbs. Nose towards +z, ground at y = 0. Vertex colours multiply the coat: over
 * 1 for light marks, near 0 for eyes and noses.
 */
export interface DogMesh {
  readonly trunk: BufferGeometry
  readonly head: BufferGeometry
  readonly upper: BufferGeometry
  readonly lower: BufferGeometry
  readonly tail: BufferGeometry
}
type Ring = readonly [z: number, y: number, rx: number, ry: number, x?: number]
type Tone = (x: number, y: number, z: number) => readonly [number, number, number]
const PLAIN: Tone = () => [1, 1, 1]

/** A closed skin over elliptical sections, rounded at both ends. */
function loft(rings: readonly Ring[], tone: Tone, around = 14): BufferGeometry {
  const pos: number[] = []
  const index: number[] = []
  const cap = (r: Ring, dir: number): Ring[] => [0.35, 0.72, 0.93].map((k) => {
    const s = Math.sqrt(1 - (1 - k) ** 2) * 0.98
    return [r[0] + dir * Math.min(r[2], r[3]) * (1 - k) * 0.8, r[1], r[2] * s, r[3] * s, r[4] ?? 0] as const
  })
  const [first, last] = [rings[0]!, rings[rings.length - 1]!]
  const dir = Math.sign(last[0] - first[0]) || 1
  const all = [...cap(first, -dir), ...rings, ...cap(last, dir).reverse()]
  for (const [z, y, rx, ry, x = 0] of all)
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2
      pos.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry, z)
    }
  for (let j = 0; j + 1 < all.length; j++)
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [j * around + i, j * around + ((i + 1) % around), (j + 1) * around + i, (j + 1) * around + ((i + 1) % around)]
      if (dir > 0) index.push(a, b, d, a, d, c)
      else index.push(a, d, b, a, c, d)
    }
  for (const [ring, z, flip] of [[0, all[0]!, dir < 0], [all.length - 1, all[all.length - 1]!, dir > 0]] as const) {
    const centre = pos.length / 3
    pos.push(z[4] ?? 0, z[1], z[0])
    for (let i = 0; i < around; i++) {
      const [a, b] = [ring * around + i, ring * around + ((i + 1) % around)]
      if (flip) index.push(centre, a, b)
      else index.push(centre, b, a)
    }
  }
  return paint(build(pos, index), tone)
}
function build(pos: number[], index: number[]): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
function paint(g: BufferGeometry, tone: Tone): BufferGeometry {
  const p = g.getAttribute('position')
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [...tone(p.getX(i), p.getY(i), p.getZ(i))]).flat(), 3))
  return g
}
function ball(x: number, y: number, z: number, r: number, tone: readonly [number, number, number], squash = 1): BufferGeometry {
  const g = new SphereGeometry(r, 10, 8).scale(1, squash, 1).translate(x, y, z)
  g.deleteAttribute('uv')
  return paint(mergeVertices(g), () => tone)
}
/** An ear: a leaf with some thickness, from its root towards `tip`. */
function ear(root: Vector3, tip: Vector3, wide: number, tone: Tone): BufferGeometry {
  const along = tip.clone().sub(root)
  const l = along.length()
  const y = along.normalize()
  const out = new Vector3(Math.sign(root.x) * 0.55, 0, 0.85)
  const x = new Vector3().crossVectors(y, out).normalize()
  const z = new Vector3().crossVectors(x, y)
  const g = loft([[0, 0, wide * 0.8, wide * 0.24], [l * 0.35, 0, wide, wide * 0.2], [l * 0.75, 0, wide * 0.62, wide * 0.14], [l * 0.97, 0, wide * 0.16, wide * 0.08]], PLAIN, 10)
  g.applyMatrix4(new Matrix4().makeBasis(x, z.clone().negate(), y).setPosition(root))
  g.computeVertexNormals()
  return paint(g, tone)
}
const DARK = [0.045, 0.04, 0.04] as const

export function dogMesh(b: Breed): DogMesh {
  const { leg, length: L, chest, loin, neck, skull, muzzle, marks } = b
  const half = L / 2
  const back = leg * 1.02
  // The top line stays level: a deeper chest hangs lower.
  const top = back + chest[1] * 0.75
  const coat: Tone = (_x, y, z) => {
    if (marks === 'saddle') return y > top - chest[1] * 0.95 && z < half + 0.12 ? [0.14, 0.15, 0.18] : [1, 1, 1]
    if (marks === 'bib') return z > half * 0.75 && y < back - chest[1] * 0.1 ? [3.2, 3.4, 3.8] : [1, 1, 1]
    if (marks === 'tan') return y < back - chest[1] * 0.35 ? [1.5, 1.35, 1.2] : [1, 1, 1]
    return y < back - chest[1] * 0.4 && z > 0 ? [1.35, 1.38, 1.4] : [1, 1, 1]
  }
  const trunk: Ring[] = [
    [-half - loin[0] * 0.75, top - loin[1] * 1.05, loin[0] * 0.72, loin[1] * 0.8],
    [-half, top - loin[1], loin[0] * 1.06, loin[1] * 1.04],
    [-half * 0.35, top - loin[1] * 0.98, loin[0] * 0.95, loin[1] * 0.95],
    [half * 0.3, top - chest[1] * 0.96, chest[0] * 0.97, chest[1] * 0.96],
    [half * 0.8, top - chest[1] * 0.98, chest[0], chest[1]],
    [half + chest[0] * 0.5, top - chest[1] * 0.85, chest[0] * 0.8, chest[1] * 0.8],
  ]
  const [nl, rise] = neck
  const root = new Vector3(0, top - chest[1] * 0.45, half + chest[0] * 0.15)
  const poll = headJoint(b)
  const collar: Tone = marks === 'saddle' ? () => [0.09, 0.14, 0.3] : () => [1, 1, 1]
  const neckGeo = loft([[0, 0, skull[0] * 1.12, chest[1] * 0.68], [nl * 0.6, 0, skull[0] * 0.92, skull[1] * 1.08], [nl * 1.15, 0, skull[0] * 0.8, skull[1] * 0.95]], PLAIN)
  neckGeo.applyMatrix4(new Matrix4().makeRotationX(-rise).setPosition(root))
  neckGeo.computeVertexNormals()
  paint(neckGeo, coat)
  const parts = [loft(trunk, coat, 18), neckGeo]
  if (marks === 'saddle') {
    // Service harness.
    parts.push(loft([[half * 0.25, top - chest[1] * 0.96, chest[0] * 1.07, chest[1] * 1.05], [half * 0.95, top - chest[1] * 0.95, chest[0] * 1.08, chest[1] * 1.04]], collar, 18))
    parts.push(loft([[half * 0.4, top - chest[1] * 0.4, chest[0] * 1.1, 0.022], [half * 0.8, top - chest[1] * 0.4, chest[0] * 1.1, 0.022]], () => [3, 4, 7], 12))
  } else {
    const c = loft([[nl * 0.55, 0, skull[0] * 1.02, skull[1] * 1.18], [nl * 0.55 + 0.012, 0, skull[0] * 1.02, skull[1] * 1.18]], () => [2.2, 0.25, 0.25], 12)
    c.applyMatrix4(new Matrix4().makeRotationX(-rise).setPosition(root))
    if (marks !== 'bib') parts.push(c)
    else c.dispose()
  }

  // Head about the poll.
  const [sw, sh, sl] = skull
  const [mw, mh, ml] = muzzle
  const tip = sl * 0.72 + ml
  const face: Tone = (_x, y, z) => (marks === 'mask' && z > sl * 0.62 ? [0.16, 0.16, 0.17] : marks === 'saddle' && z > sl * 0.55 ? [0.2, 0.18, 0.18] : marks === 'tan' && z > sl * 0.7 && y < 0 ? [1.7, 1.45, 1.25] : marks === 'bib' && z > sl * 0.6 ? [1.5, 1.55, 1.6] : [1, 1, 1])
  const head: BufferGeometry[] = [
    loft([[-sl * 0.12, 0, sw * 0.8, sh * 0.85], [sl * 0.2, 0.004, sw, sh], [sl * 0.5, 0, sw * 0.94, sh * 0.92], [sl * 0.72, -sh * 0.12, sw * 0.72, sh * 0.7]], face, 16),
    loft([[sl * 0.45, -sh * 0.3, mw * 1.25, mh * 1.2], [sl * 0.72, -sh * 0.32, mw * 1.05, mh * 1.05], [tip - mh * 0.4, -sh * 0.34, mw * 0.86, mh * 0.86]], face, 14),
    ball(0, -sh * 0.34 + mh * 0.62, tip + mh * 0.05, mw * 0.36, DARK, 0.75),
  ]
  for (const s of [-1, 1]) {
    head.push(ball(s * sw * 0.55, sh * 0.2, sl * 0.72 + (marks === 'mask' ? 0.006 : -0.012), sw * 0.17, DARK), ball(s * sw * 0.52, sh * 0.27, sl * 0.72 + sw * 0.12, sw * 0.045, [4, 4, 4]))
    const inside: Tone = (_x, _y, z) => (z > sl * 0.22 ? [0.8, 0.7, 0.68] : [0.82, 0.82, 0.82])
    const e = b.ear
    if (b.ears === 'bat') head.push(ear(new Vector3(s * sw * 0.62, sh * 0.72, sl * 0.12), new Vector3(s * (sw * 0.95), sh * 0.72 + e, sl * 0.1), e * 0.36, inside))
    if (b.ears === 'prick') head.push(ear(new Vector3(s * sw * 0.58, sh * 0.7, sl * 0.05), new Vector3(s * sw * 0.78, sh * 0.7 + e, sl * 0.08), e * 0.3, () => [0.4, 0.38, 0.38]))
    if (b.ears === 'drop') head.push(ear(new Vector3(s * sw * 0.85, sh * 0.62, sl * 0.12), new Vector3(s * sw * 1.42, sh * 0.62 - e, sl * 0.2), e * 0.33, () => [0.75, 0.72, 0.7]))
    if (b.ears === 'tipped') head.push(ear(new Vector3(s * sw * 0.66, sh * 0.7, sl * 0.05), new Vector3(s * sw * 1.25, sh * 0.7 + e * 0.45, sl * 0.3), e * 0.34, () => [0.72, 0.72, 0.72]))
  }

  const u = leg * 0.52
  const w = leg * 0.5
  const p = b.paw
  // Legs hang from their joint, towards −y.
  const down = (g: BufferGeometry): BufferGeometry => g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2))
  const sock: Tone = marks === 'bib' ? (_x, y) => (y < -w * 0.55 ? [3, 3.2, 3.5] : [1, 1, 1]) : marks === 'tan' ? () => [1.5, 1.35, 1.2] : PLAIN
  const upper = down(loft([[-p * 2.4, 0, p * 0.7, p * 1.1], [-p * 1.4, 0, p * 1.35, p * 1.9], [p * 0.1, 0, p * 1.6, p * 2.2], [u * 0.45, 0, p * 1.35, p * 1.75], [u, 0, p * 0.95, p * 1.1]], PLAIN, 10))
  const lower = down(loft([[-p * 0.2, 0, p * 0.92, p * 1.05], [w * 0.5, 0, p * 0.72, p * 0.8], [w - p * 0.8, 0, p * 0.8, p * 0.85]], PLAIN, 10))
  paint(upper, PLAIN)
  paint(lower, sock)
  const foot = paint(loft([[-p * 0.7, -w + p * 0.62, p * 0.95, p * 0.62], [p * 0.9, -w + p * 0.55, p * 1.02, p * 0.55]], PLAIN, 10), sock)

  const [tl, tr, carry] = b.tail
  const bend = marks === 'bib' ? 0.9 : marks === 'saddle' ? 0.45 : 0.25
  const tailRings: Ring[] = []
  let [ty, tz, a] = [0, 0, 0]
  for (let i = 0; i <= 6; i++) {
    const k = i / 6
    const thick = tr * (marks === 'saddle' ? 0.55 + Math.sin(k * Math.PI) * 0.6 : 1 - k * 0.65)
    tailRings.push([tz, ty, thick, thick])
    a += bend / 6
    tz -= (tl / 6) * Math.cos(a)
    ty += (tl / 6) * Math.sin(a)
  }
  void carry
  const tail = loft(tailRings, marks === 'saddle' ? () => [0.3, 0.3, 0.32] : PLAIN, 10)
  const merge = (list: BufferGeometry[]): BufferGeometry => {
    const g = mergeGeometries(list)
    for (const q of list) q.dispose()
    return g
  }
  // The head frame starts at the poll; `poll` is where the pose puts it.
  void poll
  return { trunk: merge(parts), head: merge(head), upper, lower: merge([lower, foot]), tail }
}

/** Where the head turns, in the frame of the standing dog. */
export function headJoint({ leg, length, chest, neck, skull }: Breed): Vector3 {
  const top = leg * 1.02 + chest[1] * 0.75
  return new Vector3(0, top - chest[1] * 0.45 + Math.sin(neck[1]) * neck[0] * 1.15 + skull[1] * 0.3, length / 2 + chest[0] * 0.15 + Math.cos(neck[1]) * neck[0] * 1.05)
}
export function tailJoint({ leg, length, chest, loin }: Breed): Vector3 {
  return new Vector3(0, leg * 1.02 + chest[1] * 0.75 - loin[1] * 0.45, -length / 2 - loin[0] * 1.1)
}
