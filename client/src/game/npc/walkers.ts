import type { Rect } from '../world/types'

/** Point on the rectangular loop inset from `rect` by `inset`, at distance `s` along it (wraps). Walks clockwise seen from above. */
export function loopPosition(rect: Rect, inset: number, s: number): { x: number; z: number; heading: number } {
  const x0 = rect.x0 + inset
  const x1 = rect.x1 - inset
  const z0 = rect.z0 + inset
  const z1 = rect.z1 - inset
  const w = x1 - x0
  const d = z1 - z0
  const perimeter = 2 * (w + d)
  let t = ((s % perimeter) + perimeter) % perimeter
  if (t < w) return { x: x0 + t, z: z0, heading: Math.PI / 2 } // east along the north side
  t -= w
  if (t < d) return { x: x1, z: z0 + t, heading: 0 } // south along the east side
  t -= d
  if (t < w) return { x: x1 - t, z: z1, heading: -Math.PI / 2 } // west along the south side
  t -= w
  return { x: x0, z: z1 - t, heading: Math.PI } // north along the west side
}

export function loopLength(rect: Rect, inset: number): number {
  return 2 * (rect.x1 - rect.x0 + rect.z1 - rect.z0 - 4 * inset)
}
