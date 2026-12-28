import { pointInRing } from '../realWorld/areas'
import data from './fuel.json'
import type { Spot } from './kit'

/** Petrol stations at their real addresses (tools/worldgen/fuel.mjs). */
export interface PetrolStation {
  readonly brand: string
  /** Sells compressed gas too. */
  readonly gas: boolean
  /** Outlines of the roofs over the pumps, flat [x, z, …]. */
  readonly canopies: readonly (readonly number[])[]
  /** Pumps, in a row along their local x. */
  readonly pumps: readonly Spot[]
  /** x, z, yaw (+z looks at the pumps), width, depth. */
  readonly shop: readonly [number, number, number, number, number] | null
  readonly totem: Spot | null
  /** Buildings of the map it takes the place of. */
  readonly hide: readonly string[]
}
export const PETROL_STATIONS = data as unknown as readonly PetrolStation[]
export const middle = (s: PetrolStation): readonly [number, number] => s.pumps[0] ? [s.pumps[0][0], s.pumps[0][1]] : [s.canopies[0]![0]!, s.canopies[0]![1]!]

/** Whether trees, lamps or benches would be in the way. */
export function onForecourt(x: number, z: number): boolean {
  return PETROL_STATIONS.some((s) => {
    const [mx, mz] = middle(s)
    if (Math.abs(x - mx) > 70 || Math.abs(z - mz) > 70) return false
    if (s.totem && Math.hypot(s.totem[0] - x, s.totem[1] - z) < 2.5) return true
    if (s.shop && Math.hypot(s.shop[0] - x, s.shop[1] - z) < Math.max(s.shop[3], s.shop[4]) / 2 + 1) return true
    return s.canopies.some((r) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => pointInRing(r, x + a!, z + b!)))
  })
}
