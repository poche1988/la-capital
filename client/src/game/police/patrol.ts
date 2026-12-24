import type { LiveVehicle } from '../vehicle/fleet'

export interface PatrolTarget {
  readonly x: number
  readonly z: number
  /** The suspect is in a car (ram it) rather than on foot (pull up beside them). */
  readonly driving: boolean
  /** No stars left: switch the siren off and drive on. */
  readonly calm: boolean
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** Within this distance of a suspect on foot the patrol stops so the officers can get out. */
export const STOP_RANGE = 11

/**
 * Patrol car driver: there is no road graph yet, so it steers straight at the suspect, handbrakes into sharp turns,
 * and when it is stuck against a wall it backs up with the wheel the other way, which swings the nose round.
 * Mutates the patrol's stuck/reversing timers.
 */
export function patrolControls(v: LiveVehicle, t: PatrolTarget, dt: number): { throttle: number; steer: number; handbrake: boolean } {
  const s = v.car
  if (t.calm) return { throttle: 0.35, steer: 0, handbrake: false }
  const dx = t.x - v.x
  const dz = t.z - v.z
  const dist = Math.hypot(dx, dz)
  const err = wrap(Math.atan2(dx, dz) - s.yaw)
  if (v.reversing > 0) {
    v.reversing -= dt
    return { throttle: -1, steer: -Math.sign(err) || 1, handbrake: false }
  }
  if (!t.driving && dist < STOP_RANGE) return { throttle: s.speed > 0.4 ? -1 : 0, steer: 0, handbrake: false }
  let throttle = Math.abs(err) > 1.6 && s.speed > 8 ? 0.2 : 1
  // Closing on a suspect on foot: slow down in time to pull up at STOP_RANGE, not on top of them.
  if (!t.driving && s.speed > Math.max(3, (dist - STOP_RANGE) * 0.75)) throttle = -1
  const steer = clamp(err * 2.2, -1, 1)
  const handbrake = Math.abs(err) > 1.2 && s.speed > 10
  if (throttle > 0.5 && Math.abs(s.speed) < 1.2) v.stuck += dt
  else v.stuck = Math.max(0, v.stuck - dt)
  if (v.stuck > 1) {
    v.stuck = 0
    v.reversing = 1.1
  }
  return { throttle, steer, handbrake }
}
