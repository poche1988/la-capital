import type { VehicleSpec } from './kinds'

/** Points and headings are in the car frame: nose +z, driver's side +x, heading 0 looking forward. */
export type Spot = readonly [x: number, z: number]

/** Half a body plus some air: how close to the bodywork somebody walks. */
const CLEARANCE = 0.5
/** The hips sit this far behind and above the feet in the seated pose (Driving_Loop at the size of the rigs). */
export const HIPS_BACK = 0.28
/** How far the driver's door swings (rad). */
export const DOOR_SWING = 1.15

/** Does the segment a→b cross the rectangle |x| < w, |z| < l? */
export function crosses(a: Spot, b: Spot, w: number, l: number): boolean {
  let t0 = 0
  let t1 = 1
  for (const [p, d, h] of [
    [a[0], b[0] - a[0], w],
    [a[1], b[1] - a[1], l],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) >= h) return false
      continue
    }
    const u = (-h - p) / d
    const v = (h - p) / d
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
  }
  return t1 - t0 > 1e-6
}

const lengthOf = (path: readonly Spot[]): number => path.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1]) : 0), 0)

/**
 * Ways to walk from one point to another without going through the car, shortest first: straight, or round the nose
 * or the tail. Each path starts at `from`.
 */
export function waysAround(from: Spot, to: Spot, halfWidth: number, halfLength: number): Spot[][] {
  const w = halfWidth + CLEARANCE
  const l = halfLength + CLEARANCE
  const corners: Spot[][] = [[]]
  for (const z of [l, -l]) corners.push([[w, z]], [[-w, z]], [[-w, z], [w, z]], [[w, z], [-w, z]])
  return corners
    .map((c) => [from, ...c, to])
    .filter((path) => path.every((p, i) => i === 0 || !crosses(path[i - 1]!, p, halfWidth + 0.12, halfLength + 0.12)))
    .sort((a, b) => lengthOf(a) - lengthOf(b))
}

/** Where things happen when getting in and out of a vehicle. */
export interface BoardingSpots {
  /** Standing at the handle, clear of the door's swing. */
  readonly handle: Spot
  /** Standing in the open doorway. */
  readonly doorway: Spot
  /** Hips on the edge of the seat, legs still outside. */
  readonly edge: Spot
  /** Hips at the wheel. */
  readonly hips: Spot
  /** How much the feet lift to clear the sill while the legs swing in. */
  readonly tuck: number
}

export function boardingSpots(spec: VehicleSpec): BoardingSpots {
  const { side, front, length, bottom } = spec.door
  const [sx, , sz] = spec.seat
  const rear = front - length
  if (spec.body === 'moto') {
    const beside: Spot = [side + 0.36, sz + 0.02]
    return { handle: beside, doorway: beside, edge: [sx, sz - HIPS_BACK], hips: [sx, sz - HIPS_BACK], tuck: 0 }
  }
  return {
    handle: [side + 0.45, rear - 0.16],
    doorway: [side + 0.42, front - length * 0.7],
    // Forward of the rear edge of the doorway by half a body, so nobody goes through the pillar.
    edge: [sx + 0.13, Math.max(sz - HIPS_BACK, rear + 0.24)],
    hips: [sx, sz - HIPS_BACK],
    tuck: Math.max(0.05, bottom + 0.06 - spec.feet),
  }
}

/** Outside handle of the driver's door (car frame, metres), following the door as it swings (`open` 0…1). */
export function doorHandle(spec: VehicleSpec, open: number, inset = 0): [number, number, number] {
  const { side, front, length, bottom, top } = spec.door
  const arm = length - 0.12
  const a = open * DOOR_SWING
  return [side - inset * Math.cos(a) + arm * Math.sin(a), bottom + (top - bottom) * 0.5, front - inset * Math.sin(a) - arm * Math.cos(a)]
}

export const ease = (k: number): number => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}

/** 0 before `from`, 1 after `to`, eased in between. */
export const ramp = (t: number, from: number, to: number): number => ease((t - from) / (to - from))
