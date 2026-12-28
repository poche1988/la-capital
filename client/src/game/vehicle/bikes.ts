import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bikeSpecs, type BikeId } from './bikeSpecs'
import type { MotoGeometry } from './motos'

/**
 * Bicycles built from tubes, no files, with the same parts as the motorbikes so that they share everything that makes
 * those lean, steer, fall over and be stood up again. The cranks turn on their own.
 */
export interface BikeGeometry extends MotoGeometry {
  readonly Crank: BufferGeometry
}

type P = readonly [x: number, y: number, z: number]
const UP = new Vector3(0, 1, 0)
const RUBBER = '#17181a'
const STEEL = '#b9bec4'
const DARK = '#25272b'

function tint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color)
  const n = g.getAttribute('position').count
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}
function tube(a: P, b: P, r: number, color = '#ffffff', r2 = r): BufferGeometry {
  const [from, to] = [new Vector3(...a), new Vector3(...b)]
  const along = to.clone().sub(from)
  const g = new CylinderGeometry(r2, r, along.length(), 8, 1)
  g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()))
  g.translate(...from.add(to).multiplyScalar(0.5).toArray())
  return tint(g, color)
}
const box = (at: P, size: P, color: string): BufferGeometry => tint(new BoxGeometry(...size).translate(...at), color)
const mirror = (build: (side: number) => BufferGeometry[]): BufferGeometry[] => [...build(1), ...build(-1)]

function saddle(y: number, z: number, wide: number): BufferGeometry[] {
  const back = new SphereGeometry(1, 12, 8).scale(wide, 0.035, 0.09).translate(0, y, z - 0.05)
  const nose = new SphereGeometry(1, 10, 8).scale(0.032, 0.028, 0.14).translate(0, y, z + 0.06)
  return [tint(back, DARK), tint(nose, DARK)]
}

/** A wire basket hung from the bars. */
function basket(y: number, z: number): BufferGeometry[] {
  const [w, d, h] = [0.17, 0.12, 0.2]
  const out: BufferGeometry[] = []
  for (const k of [0, 0.33, 0.66, 1]) {
    const [a, b, up] = [w * (0.82 + 0.18 * k), d * (0.82 + 0.18 * k), y - h + h * k]
    const r = k === 1 ? 0.007 : 0.0035
    out.push(tube([-a, up, z - b], [a, up, z - b], r, DARK), tube([-a, up, z + b], [a, up, z + b], r, DARK), tube([-a, up, z - b], [-a, up, z + b], r, DARK), tube([a, up, z - b], [a, up, z + b], r, DARK))
  }
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) out.push(tube([(i / 3) * w * 0.82, y - h, z + s * d * 0.82], [(i / 3) * w, y, z + s * d], 0.0035, DARK))
  for (let i = -2; i <= 2; i++) {
    for (const s of [-1, 1]) out.push(tube([s * w * 0.82, y - h, z + (i / 2) * d * 0.82], [s * w, y, z + (i / 2) * d], 0.0035, DARK))
    out.push(tube([-w * 0.82, y - h, z + (i / 2) * d * 0.82], [w * 0.82, y - h, z + (i / 2) * d * 0.82], 0.0035, DARK))
  }
  return out
}

/** Mudguard over a wheel, as an arc of short plates. */
function mudguard(z: number, r: number, from: number, to: number): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const n = 9
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => from + ((to - from) * k) / n) as [number, number]
    const mid = (a + b) / 2
    const g = new BoxGeometry(0.065, 0.006, (b - a) * r * 1.06)
    g.rotateX(mid)
    out.push(tint(g.translate(0, Math.cos(mid) * r, Math.sin(mid) * r).translate(0, 0, z), '#ffffff'))
  }
  return out
}

function wheel(r: number, tyre: number): BufferGeometry {
  const ring = (radius: number, thick: number, color: string): BufferGeometry => tint(new TorusGeometry(radius, thick, 7, 30).rotateY(Math.PI / 2), color)
  const out = [ring(r - tyre, tyre, RUBBER), ring(r - tyre * 2.1, 0.011, STEEL), tube([-0.05, 0, 0], [0.05, 0, 0], 0.024, STEEL)]
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const side = i % 2 ? 0.035 : -0.035
    out.push(tube([side, Math.cos(a + 0.35) * 0.02, Math.sin(a + 0.35) * 0.02], [0, Math.cos(a) * (r - tyre * 2.1), Math.sin(a) * (r - tyre * 2.1)], 0.0022, STEEL))
  }
  return mergeGeometries(out)
}

function crank(length: number): BufferGeometry {
  const ring = tint(new TorusGeometry(0.085, 0.007, 5, 22).rotateY(Math.PI / 2).translate(-0.045, 0, 0), STEEL)
  const spider = [0, 1, 2, 3, 4].map((i) => tube([-0.045, 0, 0], [-0.045, Math.cos((i / 5) * 6.283) * 0.085, Math.sin((i / 5) * 6.283) * 0.085], 0.006, STEEL))
  return mergeGeometries([
    ring,
    ...spider,
    tube([-0.08, 0, 0], [0.08, 0, 0], 0.016, STEEL),
    // At rest the left pedal is down and the right one up.
    ...mirror((s) => [tube([s * 0.075, 0, 0], [s * 0.085, -s * length, 0], 0.011, STEEL), box([s * 0.14, -s * length, 0], [0.095, 0.022, 0.075], DARK)]),
  ])
}

const built = new Map<BikeId, BikeGeometry>()

export function bikeGeometry(id: BikeId): BikeGeometry {
  const known = built.get(id)
  if (known) return known
  const s = bikeSpecs[id]
  const r = s.wheelRadius
  const comfy = id !== 'bici'
  const [hubF, hubR]: [P, P] = [[0, r, s.axleFront], [0, r, s.axleRear]]
  const bb: P = [0, s.peg[1], s.peg[2]]
  const top: P = [0, s.head[0], s.head[1]]
  // Down the steering axis to the crown of the fork.
  const reach = 0.15
  const crown: P = [0, top[1] - Math.cos(s.rake) * reach, top[2] + Math.sin(s.rake) * reach]
  const post: P = [0, s.saddle[0], s.saddle[1]]
  const lug: P = [0, bb[1] + (post[1] - bb[1]) * (comfy ? 0.66 : 0.78), bb[2] + (post[2] - bb[2]) * (comfy ? 0.66 : 0.78)]
  const near = (p: P, dy: number, dz = 0): P => [p[0], p[1] + dy, p[2] + dz]

  const frame = [
    tube(bb, lug, 0.018),
    tube(near(crown, 0.02), top, 0.024),
    // Step-through frames have one deep curved tube; the others a triangle.
    ...(comfy
      ? [tube(near(crown, 0.02), [0, bb[1] + 0.13, bb[2] + 0.2], 0.022), tube([0, bb[1] + 0.13, bb[2] + 0.2], bb, 0.022), tube(near(top, -0.03), [0, bb[1] + 0.27, bb[2] + 0.17], 0.015), tube([0, bb[1] + 0.27, bb[2] + 0.17], [0, lug[1] - 0.16, lug[2] + 0.05], 0.015)]
      : [tube(near(crown, 0.025), bb, 0.023), tube(near(top, -0.025), lug, 0.018)]),
    ...mirror((k) => [tube([k * 0.02, bb[1], bb[2]], [k * 0.055, hubR[1], hubR[2]], 0.011), tube([k * 0.016, lug[1], lug[2]], [k * 0.055, hubR[1], hubR[2]], 0.009)]),
    ...(comfy ? mudguard(s.axleRear, r + 0.022, -1.9, 0.75).map((g) => g.translate(0, r, 0)) : []),
  ]
  const trim = [
    tube(lug, near(post, -0.02), 0.013, STEEL),
    ...saddle(post[1], post[2], comfy ? 0.1 : 0.072),
    // The chain, on the right.
    tube([-0.045, bb[1] + 0.085, bb[2]], [-0.045, hubR[1] + 0.035, hubR[2]], 0.005, '#4a4a48'),
    tube([-0.045, bb[1] - 0.085, bb[2]], [-0.045, hubR[1] - 0.035, hubR[2]], 0.005, '#4a4a48'),
    tint(new CylinderGeometry(0.036, 0.036, 0.012, 14).rotateZ(Math.PI / 2).translate(-0.045, hubR[1], hubR[2]), '#4a4a48'),
  ]
  if (comfy) {
    const y = r * 2 + 0.05
    // Rack over the rear wheel.
    trim.push(...mirror((k) => [tube([k * 0.06, y, s.axleRear - 0.16], [k * 0.06, y, s.axleRear + 0.18], 0.006, DARK), tube([k * 0.06, y, s.axleRear - 0.05], [k * 0.06, r, s.axleRear], 0.005, DARK)]))
    for (const z of [-0.16, -0.04, 0.08]) trim.push(tube([-0.06, y, s.axleRear + z], [0.06, y, s.axleRear + z], 0.005, DARK))
  }
  const [gx, gy, gz] = s.grip
  const stem: P = [0, gy - (comfy ? 0.03 : 0.01), top[2] + (comfy ? 0.02 : 0.05)]
  const forkPaint = [...mirror((k) => [tube([k * 0.045, crown[1], crown[2]], [k * 0.05, hubF[1], hubF[2]], 0.014, '#ffffff', 0.01)]), tube([-0.05, crown[1], crown[2]], [0.05, crown[1], crown[2]], 0.016), ...(comfy ? mudguard(s.axleFront, r + 0.022, -1.5, 0.6).map((g) => g.translate(0, r, 0)) : [])]
  const forkTrim = [
    tube(top, stem, 0.014, STEEL),
    ...mirror((k) => [
      tube(stem, [k * gx * 0.55, gy, comfy ? stem[2] + 0.02 : stem[2] - 0.01], 0.011, STEEL),
      tube([k * gx * 0.55, gy, comfy ? stem[2] + 0.02 : stem[2] - 0.01], [k * (gx - 0.06), gy, gz + 0.03], 0.011, STEEL),
      tube([k * (gx - 0.07), gy, gz + 0.035], [k * (gx + 0.05), gy, gz - 0.02], 0.017, RUBBER),
      tube([k * (gx - 0.08), gy - 0.01, gz + 0.06], [k * (gx + 0.01), gy - 0.02, gz + 0.055], 0.005, STEEL),
    ]),
    ...(s.basket ? basket(gy - 0.02, s.axleFront - 0.02) : []),
  ]
  const made: BikeGeometry = {
    Paint: mergeGeometries(frame),
    Trim: mergeGeometries(trim),
    Rear: comfy ? box([0, r * 2 - 0.02, s.axleRear - 0.2], [0.05, 0.04, 0.015], '#ffffff') : box([0, post[1] - 0.12, post[2] - 0.03], [0.04, 0.05, 0.02], '#ffffff'),
    ForkPaint: mergeGeometries(forkPaint),
    ForkTrim: mergeGeometries(forkTrim),
    Front: box([0, crown[1] + 0.05, crown[2] + 0.06], [0.045, 0.045, 0.03], '#ffffff'),
    Wheel: wheel(r, s.tyre),
    Crank: crank(s.crank),
  }
  built.set(id, made)
  return made
}
