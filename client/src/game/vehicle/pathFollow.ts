/** Polyline following for ambient traffic. Flat [x0, z0, x1, z1, ...] input, as in the chunk road data. */

export interface Path {
  readonly xs: readonly number[]
  readonly zs: readonly number[]
  /** Cumulative length at each vertex. */
  readonly cum: readonly number[]
  readonly length: number
  /** Height over the ground at each vertex; absent on level streets. */
  readonly ys?: readonly number[]
}

/** Height over the ground `distance` metres into a path. */
export function heightAt(path: Path, distance: number): number {
  const { ys, cum } = path
  if (!ys) return 0
  let i = 1
  while (i < cum.length - 1 && cum[i]! < distance) i++
  const t = Math.min(1, Math.max(0, (distance - cum[i - 1]!) / (cum[i]! - cum[i - 1]! || 1)))
  return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * t
}

export function buildPath(points: readonly number[]): Path {
  const xs: number[] = []
  const zs: number[] = []
  const cum: number[] = []
  let total = 0
  for (let i = 0; i + 1 < points.length; i += 2) {
    const [x, z] = [points[i] ?? 0, points[i + 1] ?? 0]
    if (xs.length > 0) total += Math.hypot(x - (xs[xs.length - 1] ?? 0), z - (zs[zs.length - 1] ?? 0))
    xs.push(x)
    zs.push(z)
    cum.push(total)
  }
  return { xs, zs, cum, length: total }
}

export interface PathSample {
  readonly x: number
  readonly z: number
  /** Heading of travel along increasing distance, forward = (sin yaw, cos yaw). */
  readonly yaw: number
}

export function sampleAt(path: Path, distance: number): PathSample {
  const s = Math.min(Math.max(distance, 0), path.length)
  let i = 1
  while (i < path.cum.length - 1 && (path.cum[i] ?? 0) < s) i++
  const [x0, z0, x1, z1] = [path.xs[i - 1] ?? 0, path.zs[i - 1] ?? 0, path.xs[i] ?? 0, path.zs[i] ?? 0]
  const segment = (path.cum[i] ?? 0) - (path.cum[i - 1] ?? 0)
  const t = segment > 0 ? (s - (path.cum[i - 1] ?? 0)) / segment : 0
  return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, yaw: Math.atan2(x1 - x0, z1 - z0) }
}

/** Offsets a sample sideways (to the right of travel) to keep to a lane. */
export function laneOffset(p: PathSample, offset: number): PathSample {
  return { ...p, x: p.x - Math.cos(p.yaw) * offset, z: p.z + Math.sin(p.yaw) * offset }
}

/** Minimum-jerk lane change. Both lateral speed and acceleration vanish at either endpoint. */
export function passOffset(lane:number,elapsed:number){
  const t=Math.max(0,Math.min(1,elapsed/1.85,(6-elapsed)/1.85))
  return lane*(1-1.85*t*t*t*(10-15*t+6*t*t))
}
