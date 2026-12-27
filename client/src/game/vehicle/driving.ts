import { Vector3, type Group } from 'three'
import type { Human } from '../player/humans'
import type { LiveVehicle } from './fleet'

/** Rim of the steering wheel, and how it is tipped back (tools/assets/cars.py). */
const RIM = 0.175
const TILT = 0.42
const hands = [new Vector3(), new Vector3()] as const
const feet = [new Vector3(), new Vector3()] as const

/**
 * Hands at ten to two on the steering wheel, going round with it, and feet on the floor. Call before `animate`;
 * `frame` is the body of the car.
 */
export function driveSeated(h: Human, v: LiveVehicle, frame: Group): void {
  const wheel = v.spec.steering
  if (!wheel) return
  frame.updateWorldMatrix(true, false)
  const turn = Math.max(-0.75, Math.min(0.75, v.car.steer * 1.6))
  const [sx, , sz] = v.spec.seat
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    // Turning left (positive steer) brings the left hand down.
    const a = side > 0 ? 0.42 - turn : Math.PI - 0.42 - turn
    const up = Math.sin(a) * RIM
    // The wrist stays a little behind and outside the rim.
    hands[i].set(wheel[0] + Math.cos(a) * RIM + side * 0.02, wheel[1] + up * Math.cos(TILT), wheel[2] + up * Math.sin(TILT) - 0.06).applyMatrix4(frame.matrixWorld)
    feet[i].set(sx + side * 0.14, v.spec.feet, sz + 0.14).applyMatrix4(frame.matrixWorld)
    h.hold(i === 0 ? 'armL' : 'armR', hands[i])
    h.hold(i === 0 ? 'legL' : 'legR', feet[i])
  }
  h.aim(0, 0.08)
}
