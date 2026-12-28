import { newDriver, paceFor, progress } from '../vehicle/driver'
import { fleet, type LiveVehicle } from '../vehicle/fleet'
import { extendTrip, forget, placesOn, startTrip, type RoadGraph, type Trip } from '../vehicle/roadGraph'
import { lookAhead, pathPose } from '../vehicle/traffic'

export interface PatrolTarget {
  readonly x: number
  readonly z: number
  /** The suspect is in a car (ram it) rather than on foot (pull up beside them). */
  readonly driving: boolean
  /** No stars left: switch the siren off and drive on. */
  readonly calm: boolean
  /** No building in between. Out of sight they come through the streets instead of through the walls. */
  readonly seen?: boolean
  /** Its velocity (m/s), to cut it off instead of following it. */
  readonly vx?: number
  readonly vz?: number
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** Within this distance of a suspect on foot the patrol stops so the officers can get out. */
export const STOP_RANGE = 11

/** They take corners the way the police do. */
const COP = { ...newDriver(1), lateral: 9.5, brake: 11 }
const COP_SPEED = 27

/** Where to join the streets: close by, and rather the way the car already points. */
export function joinStreets(g: RoadGraph, x: number, z: number, yaw: number): Trip | null {
  let best: Trip | null = null
  let least = 40
  let at: { exit: Parameters<typeof startTrip>[1]; distance: number } | null = null
  for (const p of placesOn(g, x, z, 0, 40)) {
    const cost = Math.hypot(p.x - x, p.z - z) + 9 * (1 - Math.cos(p.yaw - yaw))
    if (cost < least) [at, least] = [p, cost]
  }
  if (at) best = startTrip(g, at.exit, at.distance)
  return best
}

/** Through the streets towards the suspect: the wheel and the pedals, or null when there is no way. */
function alongStreets(v: LiveVehicle, t: PatrolTarget, dt: number): { throttle: number; steer: number; handbrake: boolean } | null {
  if (!fleet.streets) return null
  if (!v.path || v.path.ended || Math.hypot(pathPose(v.path, v.travelled).x - v.x, pathPose(v.path, v.travelled).z - v.z) > 16) {
    v.path = joinStreets(fleet.streets, v.x, v.z, v.car.yaw)
    v.travelled = 0
    v.ahead.from = -Infinity
    if (!v.path) return null
  }
  const p = v.path
  const s = v.car
  if (p.length - v.travelled < 60) {
    extendTrip(fleet.streets, p, v.travelled + 90, Math.random, t)
    forget(p, v.travelled)
  }
  v.travelled += progress(p, v.travelled, v.x, v.z, Math.max(2, s.speed), dt)
  const look = 4.5 + Math.max(0, s.speed) * 0.42
  const aim = pathPose(p, v.travelled + look)
  const bearing = wrap(Math.atan2(aim.x - v.x, aim.z - v.z) - s.yaw)
  const want = Math.atan((2 * v.spec.config.wheelBase * Math.sin(clamp(bearing, -1.5, 1.5))) / look)
  const pace = paceFor(lookAhead(v.ahead, p, v.travelled), v.travelled, COP_SPEED, COP)
  const lock = Math.min(v.spec.config.maxSteer, Math.atan((v.spec.config.wheelBase * v.spec.config.lateralGrip) / Math.max(1, s.speed ** 2)) + 0.1)
  return { throttle: s.speed < pace ? 1 : s.speed > pace + 1.5 ? -1 : 0, steer: clamp(want / lock, -1, 1), handbrake: false }
}

/** A push of the bearing away from whatever is parked or driving right in front. */
function dodge(v: LiveVehicle, t: PatrolTarget): number {
  const s = v.car
  const reach = 6 + Math.max(0, s.speed) * 0.7
  let push = 0
  for (const o of fleet.live.values()) {
    if (o === v || Math.hypot(o.x - t.x, o.z - t.z) < 2) continue
    const [dx, dz] = [o.x - v.x, o.z - v.z]
    const along = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)
    if (along < 0 || along > reach) continue
    const side = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw)
    if (Math.abs(side) < 2.4) push -= (side >= 0 ? 1 : -1) * 0.4 * (1 - along / reach)
  }
  return push
}

/**
 * Patrol car driver: with the suspect in sight it goes for where they will be, handbrakes into sharp turns,
 * and when it is stuck against a wall it backs up with the wheel the other way, which swings the nose round.
 * Mutates the patrol's stuck/reversing timers.
 */
export function patrolControls(v: LiveVehicle, t: PatrolTarget, dt: number): { throttle: number; steer: number; handbrake: boolean } {
  const s = v.car
  if (t.calm) return { throttle: 0.35, steer: 0, handbrake: false }
  const dist = Math.hypot(t.x - v.x, t.z - v.z)
  const lead = t.driving && t.seen !== undefined ? Math.min(1.1, dist / 32) : 0
  const dx = t.x + (t.vx ?? 0) * lead - v.x
  const dz = t.z + (t.vz ?? 0) * lead - v.z
  let err = wrap(Math.atan2(dx, dz) - s.yaw)
  if (v.reversing > 0) {
    v.reversing -= dt
    return { throttle: -1, steer: -Math.sign(err) || 1, handbrake: false }
  }
  if (t.seen === false && dist > STOP_RANGE && v.stuck <= 1) {
    const way = alongStreets(v, t, dt)
    if (way) {
      watchStuck(v, way.throttle, dt)
      return way
    }
  }
  err = wrap(err + dodge(v, t))
  if (!t.driving && dist < STOP_RANGE) return { throttle: s.speed > 0.4 ? -1 : 0, steer: 0, handbrake: false }
  let throttle = Math.abs(err) > 1.6 && s.speed > 8 ? 0.2 : 1
  // Closing on a suspect on foot: slow down in time to pull up at STOP_RANGE, not on top of them.
  if (!t.driving && s.speed > Math.max(3, (dist - STOP_RANGE) * 0.75)) throttle = -1
  const steer = clamp(err * 2.2, -1, 1)
  const handbrake = Math.abs(err) > 1.2 && s.speed > 10
  watchStuck(v, throttle, dt)
  return { throttle, steer, handbrake }
}

function watchStuck(v: LiveVehicle, throttle: number, dt: number): void {
  if (throttle > 0.5 && Math.abs(v.car.speed) < 1.2) v.stuck += dt
  else v.stuck = Math.max(0, v.stuck - dt)
  if (v.stuck > 1) {
    v.stuck = 0
    v.reversing = 1.1
    v.path = null
  }
}
