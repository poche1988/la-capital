import { Vector3, type Object3D } from 'three'
import type { Human } from '../player/humans'
import { kickAt, type Move } from './moves'

const at = [new Vector3(), new Vector3()] as const
const foot = new Vector3()

/** Fists up in front of the face (`weight` 1) or a loose fighting stance (less). Call before `animate`. */
export function guardPose(h: Human, model: Object3D, weight: number): void {
  if (weight < 0.03) return
  model.updateWorldMatrix(true, false)
  for (const [i, side, limb] of [[0, 1, 'armL'], [1, -1, 'armR']] as const) {
    at[i].set(side * (0.15 - 0.04 * weight), 1.38 + 0.14 * weight, i === 0 ? 0.4 : 0.31).applyMatrix4(model.matrixWorld)
    h.hold(limb, at[i], Math.min(1, weight * 1.15))
  }
}

/** The right leg of a front kick, with the back leaning away from it. */
export function kickPose(h: Human, model: Object3D, t: number, move: Move): void {
  const k = kickAt(t, move)
  model.updateWorldMatrix(true, false)
  h.hold('legR', foot.set(-0.1, k.up, k.ahead).applyMatrix4(model.matrixWorld), k.weight)
  h.aim(0, -0.4 * k.weight)
}
