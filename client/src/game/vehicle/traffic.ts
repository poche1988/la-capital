import { sampleAt, type Path, type PathSample } from './pathFollow'
import { wrap } from './roadGraph'

type Point = { readonly x: number; readonly z: number }

/** Place and heading `travelled` metres into a path, `aside` metres to the right of it. */
export function pathPose(path: Path, travelled: number, aside = 0): PathSample {
  const p = sampleAt(path, travelled)
  const a = sampleAt(path, travelled - 1.4)
  const b = sampleAt(path, travelled + 1.4)
  const yaw = Math.atan2(b.x - a.x, b.z - a.z)
  return { x: p.x - Math.cos(yaw) * aside, z: p.z + Math.sin(yaw) * aside, yaw }
}

const STEP = 2
const POINTS = 20
/** How many of the points are looked at for crossings (20 m). */
const CROSSING_POINTS = 11

/** What a driver has in front: points of the way every two metres. Worked out once, then compared with everybody. */
export interface Ahead {
  /** Metres into the path of the first point. */
  from: number
  readonly xs: Float32Array
  readonly zs: Float32Array
  readonly yaws: Float32Array
}
export const newAhead = (): Ahead => ({ from: -Infinity, xs: new Float32Array(POINTS), zs: new Float32Array(POINTS), yaws: new Float32Array(POINTS) })

/** Looks ahead again once the car has moved on (half a metre is close enough). */
export function lookAhead(a: Ahead, path: Path, travelled: number): Ahead {
  if (travelled - a.from < 0.5 && travelled >= a.from) return a
  a.from = travelled
  const { xs, zs, cum } = path
  let i = 1
  for (let n = 0; n < POINTS; n++) {
    const d = Math.min(path.length, travelled + n * STEP)
    while (i < cum.length - 1 && cum[i]! < d) i++
    const [dx, dz] = [xs[i]! - xs[i - 1]!, zs[i]! - zs[i - 1]!]
    const k = Math.max(0, d - cum[i - 1]!) / (cum[i]! - cum[i - 1]! || 1)
    a.xs[n] = xs[i - 1]! + dx * k
    a.zs[n] = zs[i - 1]! + dz * k
    a.yaws[n] = Math.atan2(dx, dz)
  }
  return a
}

/** Metres along the way until it passes within `halfWidth` of a point (Infinity if it does not). */
export function gapTo(a: Ahead, travelled: number, p: Point, halfWidth: number): number {
  const reach = POINTS * STEP + halfWidth
  if (Math.abs(p.x - a.xs[0]!) > reach || Math.abs(p.z - a.zs[0]!) > reach) return Infinity
  for (let n = 0; n < POINTS; n++) {
    const [dx, dz, yaw] = [p.x - a.xs[n]!, p.z - a.zs[n]!, a.yaws[n]!]
    if (dx * dx + dz * dz > (halfWidth + STEP) ** 2) continue
    const along = dx * Math.sin(yaw) + dz * Math.cos(yaw)
    if (along < 0 || along > STEP || Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) > halfWidth) continue
    const d = a.from + n * STEP + along - travelled
    if (d > 0.3) return d
  }
  return Infinity
}

/** Speed that takes the bends of the next metres comfortably. */
export function bendSpeed(a: Ahead, cruise: number): number {
  let turn = 0
  for (let n = 2; n <= 6; n++) turn = Math.max(turn, Math.abs(wrap(a.yaws[n]! - a.yaws[0]!)))
  return turn < 0.2 ? cruise : Math.min(cruise, Math.max(3.8, 9 - turn * 4))
}

export interface Crossing {
  /** Metres to where the two ways meet, for each. */
  readonly mine: number
  readonly theirs: number
}

/** Where two cars would meet if both go on, or null. Cars going the same way are not a crossing. */
export function crossingOf(a: Ahead, b: Ahead, gap = 2.3): Crossing | null {
  const reach = CROSSING_POINTS * STEP * 2 + gap
  if (Math.abs(a.xs[0]! - b.xs[0]!) > reach || Math.abs(a.zs[0]! - b.zs[0]!) > reach) return null
  let best = Infinity
  let mine = 0
  for (let i = 0; i < CROSSING_POINTS && i < best; i++) {
    for (let j = 0; j < CROSSING_POINTS && i + j < best; j++) {
      const [dx, dz] = [a.xs[i]! - b.xs[j]!, a.zs[i]! - b.zs[j]!]
      if (dx * dx + dz * dz > gap * gap) continue
      const angle = Math.abs(wrap(a.yaws[i]! - b.yaws[j]!))
      if (angle > 0.45 && angle < 2.7) [best, mine] = [i + j, i]
    }
  }
  return best === Infinity ? null : { mine: mine * STEP, theirs: (best - mine) * STEP }
}

/** Who waits at a crossing: whoever is further from it, and between equals the one with the higher number. */
export const yields = (c: Crossing, me: number, other: number): boolean => (Math.abs(c.mine - c.theirs) > 1 ? c.mine > c.theirs : me > other)
