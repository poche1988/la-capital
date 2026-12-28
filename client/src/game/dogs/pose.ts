import { Matrix4, Quaternion, Vector3, Euler } from 'three'
import type { Breed } from './breeds'
import { headJoint, tailJoint } from './dogMesh'

/** What a dog is doing with its body; the pose follows from it. Pure. */
export interface DogState {
  x: number
  z: number
  y: number
  yaw: number
  /** m/s, and metres run (drives the gait). */
  speed: number
  run: number
  scale: number
  /** 0…1 each. */
  sit: number
  lie: number
  /** Where the head looks, from straight ahead. */
  headYaw: number
  headPitch: number
  /** 0…1: how much the tail wags. */
  wag: number
  /** Seconds since the last bark; < 0.25 the mouth and the chest jerk. */
  bark: number
  time: number
}

/** Matrices of a dog: trunk, head, tail, four upper legs, four lower legs (front left, front right, hind left, hind right). */
export const PARTS = 11
const root = new Matrix4()
const body = new Matrix4()
const local = new Matrix4()
const joint = new Matrix4()
const [p, q, s, e] = [new Vector3(), new Quaternion(), new Vector3(1, 1, 1), new Euler()]
const at = (m: Matrix4, x: number, y: number, z: number, rx: number, ry = 0, rz = 0): Matrix4 => m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s)

const joints = new WeakMap<Breed, { head: Vector3; tail: Vector3 }>()
/** Diagonal pairs at a trot; fore and hind together at a gallop. */
const TROT = [0, 0.5, 0.5, 0]
const GALLOP = [0, 0.12, 0.55, 0.67]

export function poseDog(d: DogState, b: Breed, out: Matrix4[]): void {
  let j = joints.get(b)
  if (!j) joints.set(b, (j = { head: headJoint(b), tail: tailJoint(b) }))
  const { leg, length: L } = b
  const half = L / 2
  const gallop = Math.min(1, Math.max(0, (d.speed / d.scale - b.pace[0] * 1.6) / (b.pace[1] * 0.5)))
  const moving = Math.min(1, d.speed / 0.4)
  const stride = leg * (2.6 + gallop * 3.4)
  const cycle = d.run / (stride * d.scale)
  const swing = (0.42 + 0.35 * gallop) * moving
  const jerk = d.bark < 0.22 ? Math.sin((d.bark / 0.22) * Math.PI) : 0
  const bob = moving * leg * (0.03 + 0.1 * gallop) * Math.sin(cycle * Math.PI * (gallop > 0.5 ? 2 : 4))
  const rock = gallop * 0.16 * Math.min(1, leg / 0.35) * Math.sin(cycle * Math.PI * 2 + 0.8)
  root.compose(p.set(d.x, d.y, d.z), q.setFromEuler(e.set(0, d.yaw, 0)), s.set(d.scale, d.scale, d.scale))
  s.set(1, 1, 1)
  // Sitting drops the hips and leaves the shoulders where they are; lying down lowers both.
  // A low dog has less way to go: its belly is on the ground sooner.
  const down = Math.min(leg * 0.7, leg * 0.98 - b.chest[1] * 1.22)
  const hipDrop = Math.min(leg * 0.42, down) * d.sit + down * d.lie
  const frontDrop = down * d.lie
  const pitch = Math.asin(Math.max(-0.8, Math.min(0.8, (hipDrop - frontDrop) / L))) + rock + jerk * 0.05
  const y = bob - (hipDrop + frontDrop) / 2
  // About the middle of the back.
  body.copy(root).multiply(at(local, 0, leg + y, 0, -pitch)).multiply(joint.makeTranslation(0, -leg, 0))
  out[0]!.copy(body)
  // The head stays level while the trunk tilts.
  out[1]!.copy(body).multiply(at(local, j.head.x, j.head.y, j.head.z, pitch * 0.85 - d.headPitch - jerk * 0.28, d.headYaw))
  const wag = d.wag * Math.sin(d.time * 17) * 0.55
  out[2]!.copy(body).multiply(at(local, j.tail.x, j.tail.y, j.tail.z, b.tail[2] * (1 - 0.35 * d.sit) + pitch * 0.4 + d.wag * 0.25, wag))
  for (let i = 0; i < 4; i++) {
    const hind = i > 1
    const side = i % 2 ? -1 : 1
    const phase = cycle + TROT[i]! * (1 - gallop) + GALLOP[i]! * gallop
    const a = Math.sin(phase * Math.PI * 2) * swing
    const lift = Math.max(0, Math.cos(phase * Math.PI * 2)) * moving
    // Rest: the hind leg is folded like a Z; sitting and lying close it.
    let up = hind ? -0.32 : 0.12
    let low = hind ? 0.62 : -0.16
    if (hind) {
      up += -0.95 * d.sit - 1.0 * d.lie
      low += 1.05 * d.sit + 1.35 * d.lie
    } else {
      up += -1.25 * d.lie
      low += -0.2 * d.lie
    }
    up += -a
    low += hind ? lift * 0.75 : lift * (0.9 + 0.3 * gallop)
    // Hips and shoulders go with the trunk, the legs hang from them in the frame of the ground.
    const zAt = hind ? -half : half * 0.86
    const drop = hind ? hipDrop : frontDrop
    joint.copy(root).multiply(at(local, side * b.half, leg + bob - drop + Math.sin(rock) * zAt, zAt + (hind ? 0.02 : 0) * L, up))
    out[3 + i]!.copy(joint)
    out[7 + i]!.copy(joint).multiply(at(local, 0, -leg * 0.52, 0, low))
  }
}
