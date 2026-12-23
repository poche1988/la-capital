export interface PathSample {
  readonly x: number
  readonly z: number
  /** Heading in radians (rotation about y) facing the direction of travel. */
  readonly heading: number
}

export function polylineLength(points: readonly number[]): number {
  let total = 0
  for (let i = 2; i + 1 < points.length; i += 2) total += Math.hypot((points[i] ?? 0) - (points[i - 2] ?? 0), (points[i + 1] ?? 0) - (points[i - 1] ?? 0))
  return total
}

/**
 * Position along a polyline after travelling `s` metres, bouncing between the two ends, shifted sideways by `lateral`
 * metres (positive = right-hand side of the direction of travel, so opposite directions keep to their own side).
 */
export function pingPong(points: readonly number[], s: number, lateral: number): PathSample {
  const length = polylineLength(points)
  if (length <= 0 || points.length < 4) return { x: points[0] ?? 0, z: points[1] ?? 0, heading: 0 }
  const cycle = 2 * length
  const m = ((s % cycle) + cycle) % cycle
  const forward = m <= length
  let d = forward ? m : cycle - m
  for (let i = 2; i + 1 < points.length; i += 2) {
    const [x0, z0, x1, z1] = [points[i - 2] ?? 0, points[i - 1] ?? 0, points[i] ?? 0, points[i + 1] ?? 0]
    const len = Math.hypot(x1 - x0, z1 - z0)
    if (d <= len || i + 3 >= points.length) {
      const t = len > 0 ? Math.min(d / len, 1) : 0
      const dir = forward ? 1 : -1
      const dx = ((x1 - x0) / (len || 1)) * dir
      const dz = ((z1 - z0) / (len || 1)) * dir
      // Right-hand normal on a ground plane with x east, z south is (-dz, dx).
      return { x: x0 + (x1 - x0) * t - dz * lateral, z: z0 + (z1 - z0) * t + dx * lateral, heading: Math.atan2(dx, dz) }
    }
    d -= len
  }
  return { x: points[0] ?? 0, z: points[1] ?? 0, heading: 0 }
}
