import { leanFor, gearbox, sway, type CarState } from './dynamics'
import type { Path } from './pathFollow'
import type { VehicleSpec } from './kinds'
import { pathPose, type Ahead } from './traffic'
import { wrap } from './roadGraph'

/**
 * How the drivers of the city drive. They hold a steering wheel: they aim at a point of their lane a little ahead (pure
 * pursuit, Coulter 1992) and the car goes where its front wheels point, so it cuts and swings like a real one. Their right
 * foot follows the Intelligent Driver Model (Treiber, Hennecke and Helbing 2000): a time gap to the car in front, gentle
 * braking when it can be, hard when it must. Each one has their own hurry. Pure; Vehicle.tsx feeds it. See docs/DRIVING.md.
 */
export interface Driver {
  /** Seconds kept to the car in front, how briskly they pull away and how hard they like to brake (m/s²). */
  readonly headway: number
  readonly accel: number
  readonly brake: number
  /** Their idea of the speed limit, and the sideways push they put up with in a bend (m/s²). */
  readonly pace: number
  readonly lateral: number
  /** What the car is doing now (m/s²); it changes at the rate a foot moves. */
  acc: number
  /** Backing up to get straight: seconds left. */
  backing: number
  /** Seconds in front of something that should not be there. */
  held: number
  /** Seconds pushing against something. */
  jam: number
  /** 1 turning left, -1 right, 0 no indicator. */
  signal: -1 | 0 | 1
  /** Seconds until they can use the horn or shout again. */
  hush: number
}

/** A driver out of a number: the same number, the same driver. */
export function newDriver(seed: number): Driver {
  const r = (k: number): number => {
    const v = Math.sin((seed + 1) * k) * 43758.5453
    return v - Math.floor(v)
  }
  // Somebody in a hurry is so in everything.
  const hurry = r(12.9898)
  const mix = (a: number, b: number, k: number): number => a + (b - a) * (0.7 * hurry + 0.3 * r(k))
  return { headway: mix(1.9, 0.9, 78.233), accel: mix(1.7, 3, 39.425), brake: mix(2.4, 3.8, 94.673), pace: mix(0.88, 1.28, 17.137), lateral: mix(2.6, 4.4, 53.771), acc: 0, backing: 0, held: 0, jam: 0, signal: 0, hush: 2 + 6 * r(28.991) }
}

/** Hardest they can brake, and the room they leave when stopped (m). */
const EMERGENCY = 9
const ROOM = 1.8
/** How fast the foot goes from one pedal to the other (m/s³): calmly, and in a fright. */
const CALM = 7
const FRIGHT = 60

/** Acceleration for a free road at `limit` with something `gap` metres ahead that moves at `theirs`. */
export function follow(d: Driver, v: number, limit: number, gap: number, theirs: number): number {
  const free = v > limit ? -Math.min(d.brake, (v - limit) * 1.6) : d.accel * (1 - (v / Math.max(limit, 0.1)) ** 4)
  if (gap === Infinity) return free
  const want = ROOM + Math.max(0, v * d.headway + (v * (v - theirs)) / (2 * Math.sqrt(d.accel * d.brake)))
  const g = Math.max(0.05, gap)
  // Close behind a car that pulls away there is no need to brake.
  return Math.max(-EMERGENCY, Math.min(free, d.accel * (1 - (want / g) ** 2)))
}

/** Speed at which to be now so that every bend ahead can be taken comfortably, braking in time for it. */
export function paceFor(a: Ahead, travelled: number, limit: number, d: Driver): number {
  let best = limit
  for (let n = 1; n + 1 < a.xs.length; n++) {
    const span = Math.hypot(a.xs[n + 1]! - a.xs[n - 1]!, a.zs[n + 1]! - a.zs[n - 1]!)
    if (span < 1) break // the way ends here
    const bend = Math.abs(wrap(a.yaws[n + 1]! - a.yaws[n - 1]!)) / span
    if (bend < 0.008) continue
    const there = Math.sqrt(d.lateral / bend)
    if (there >= limit) continue
    const away = Math.max(0, a.from + n * 2 - 2 - travelled)
    best = Math.min(best, Math.sqrt(there * there + 2 * d.brake * 0.7 * away))
  }
  return Math.max(2.2, best)
}

/** Which way they turn in the next metres. */
export function turnAhead(a: Ahead, reach = 11): -1 | 0 | 1 {
  let most = 0
  for (let n = 1; n < reach && n < a.yaws.length; n++) {
    const t = wrap(a.yaws[n]! - a.yaws[0]!)
    if (Math.abs(t) > Math.abs(most)) most = t
  }
  return most > 0.6 ? 1 : most < -0.6 ? -1 : 0
}

const lookFor = (v: number): number => 3 + 0.48 * v

/**
 * Turns the wheel and moves the car `dt` along: the new place of its middle and its heading. `aside` moves the line to
 * the right of the way (overtaking goes left, negative).
 */
export function steerAlong(at: { x: number; z: number }, s: CarState, d: Driver, spec: VehicleSpec, path: Path, travelled: number, aside: number, dt: number): { x: number; z: number; yaw: number } {
  const L = spec.config.wheelBase
  const back = -spec.axleRear
  const v = Math.max(0, s.speed)
  const [rx, rz] = [at.x - Math.sin(s.yaw) * back, at.z - Math.cos(s.yaw) * back]
  const lock = Math.min(0.78, spec.config.maxSteer * 1.2)
  let speed = s.speed
  let want: number
  const goal = pathPose(path, travelled + lookFor(v), aside)
  const [dx, dz] = [goal.x - rx, goal.z - rz]
  const bearing = wrap(Math.atan2(dx, dz) - s.yaw)
  const reach = Math.max(2.5, Math.hypot(dx, dz))
  if (d.backing > 0) {
    // Back with the wheel the other way, which brings the nose round.
    d.backing = Math.abs(bearing) < 0.35 ? 0 : d.backing - dt
    want = -Math.sign(bearing) * lock
    speed += (-2 - speed) * (1 - Math.exp(-3 * dt))
  } else {
    want = Math.atan((2 * L * Math.sin(Math.max(-1.57, Math.min(1.57, bearing)))) / reach)
    if (Math.abs(bearing) > 1.9 && v < 2.5) d.backing = 2.6
  }
  want = Math.max(-lock, Math.min(lock, want))
  // Hands turn a wheel only so fast, and faster while manoeuvring.
  const rate = (spec.moto ? 2.2 : 1.35) * dt
  s.steer += Math.max(-rate, Math.min(rate, (want - s.steer) * (1 - Math.exp(-14 * dt))))
  s.speed = speed
  s.yawRate = (speed / L) * Math.tan(s.steer)
  // The rear axle rolls where the car points; the middle of the car follows from it.
  const yaw = s.yaw + s.yawRate * dt
  const mid = s.yaw + (s.yawRate * dt) / 2
  const [nx, nz] = [rx + Math.sin(mid) * speed * dt, rz + Math.cos(mid) * speed * dt]
  return { x: nx + Math.sin(yaw) * back, z: nz + Math.cos(yaw) * back, yaw }
}

/** Metres of the way covered by being now at (x, z): never backwards, and no faster than the car. */
export function progress(path: Path, travelled: number, x: number, z: number, v: number, dt: number): number {
  const p = pathPose(path, travelled)
  const along = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw)
  return Math.max(0, Math.min(along, Math.max(0, v) * dt * 2.5 + 0.02))
}

/** The foot moves: acceleration towards what `follow` asks. */
export function pedal(s: CarState, d: Driver, ask: number, dt: number): void {
  const jerk = (ask < -4.5 ? FRIGHT : CALM) * dt
  d.acc += Math.max(-jerk, Math.min(jerk, ask - d.acc))
  // Nobody holds the brake once stopped.
  if (s.speed <= 0.05 && d.acc < 0 && d.backing <= 0) d.acc = Math.max(d.acc, -0.5)
  if (d.backing <= 0) s.speed = Math.max(s.speed < 0 ? s.speed : 0, s.speed + (s.speed < 0 ? 3 : d.acc) * dt)
}

/** Engine, body and brake lights of a car that is driven this way. */
export function bodyOf(s: CarState, d: Driver, spec: VehicleSpec, before: number, dt: number): void {
  const lon = (s.speed - before) / Math.max(dt, 1e-3)
  s.braking = d.acc < -0.9 || (s.speed < 0.3 && d.acc <= 0)
  s.skid = 0
  s.slip = 0
  // Town traffic uses the lower half of the engine.
  gearbox(s, s.speed < 0.2 && d.acc <= 0 ? 0 : Math.max(0, Math.min(1, 0.22 + d.acc * 0.3)), spec.config, 0, dt)
  const lat = s.speed * s.yawRate
  if (spec.moto) {
    s.roll += (leanFor(lat) - s.roll) * (1 - Math.exp(-6 * dt))
    s.pitch += ((s.braking ? 0.03 : 0) - s.pitch) * (1 - Math.exp(-6 * dt))
  } else sway(s, Math.max(-10, Math.min(6, lon)), lat, spec.config, dt)
}
