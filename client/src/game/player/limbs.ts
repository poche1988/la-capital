import { Quaternion, Vector3, type Object3D } from 'three'

/** An arm or a leg: two bones and the hand or foot at their end. */
export interface Limb {
  readonly upper: Object3D
  readonly lower: Object3D
  readonly end: Object3D
}

const a = new Vector3()
const b = new Vector3()
const c = new Vector3()
const goal = new Vector3()
const along = new Vector3()
const side = new Vector3()
const knee = new Vector3()
const from = new Vector3()
const to = new Vector3()
const parentQ = new Quaternion()
const delta = new Quaternion()

/** Turns `bone` (keeping its joint in place) so that what points along `was` ends up pointing along `now` (world). */
function swing(bone: Object3D, was: Vector3, now: Vector3): void {
  if (!bone.parent || was.lengthSq() < 1e-10 || now.lengthSq() < 1e-10) return
  bone.parent.getWorldQuaternion(parentQ)
  delta.setFromUnitVectors(was.normalize(), now.normalize())
  // local = parent⁻¹ · delta · parent · local
  bone.quaternion.premultiply(parentQ).premultiply(delta).premultiply(parentQ.invert())
  bone.updateWorldMatrix(false, true)
}

/**
 * Two-bone inverse kinematics: bends the limb so its end reaches `target` (world), with the elbow or knee towards
 * `pole` (world direction). `weight` 0 leaves the animated pose, 1 reaches all the way; out of reach it stretches out
 * straight. World matrices must be current.
 */
export function reach({ upper, lower, end }: Limb, target: Vector3, pole: Vector3, weight = 1): void {
  if (weight <= 0) return
  a.setFromMatrixPosition(upper.matrixWorld)
  b.setFromMatrixPosition(lower.matrixWorld)
  c.setFromMatrixPosition(end.matrixWorld)
  const l1 = a.distanceTo(b)
  const l2 = b.distanceTo(c)
  if (l1 < 1e-4 || l2 < 1e-4) return
  goal.copy(c).lerp(target, Math.min(1, weight))
  along.copy(goal).sub(a)
  const d = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) * 1.001 + 1e-4, along.length()))
  if (along.lengthSq() < 1e-10) return
  along.normalize()
  // Where the joint bends to: from the animated direction to the pole as the weight grows, square to the limb.
  side.copy(b).sub(a).normalize().lerp(from.copy(pole).normalize(), Math.min(1, weight))
  side.addScaledVector(along, -side.dot(along))
  if (side.lengthSq() < 1e-8) side.set(0, 1, 0).addScaledVector(along, -along.y)
  side.normalize()
  const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
  knee.copy(a).addScaledVector(along, cos * l1).addScaledVector(side, Math.sqrt(1 - cos * cos) * l1)
  goal.copy(a).addScaledVector(along, d)
  swing(upper, from.copy(b).sub(a), to.copy(knee).sub(a))
  b.setFromMatrixPosition(lower.matrixWorld)
  c.setFromMatrixPosition(end.matrixWorld)
  swing(lower, from.copy(c).sub(b), to.copy(goal).sub(b))
}
