import data from './stations.json'

/** Docks of the city's public bicycles (tools/worldgen/stations.mjs): middle, and the heading from the dock to the street. */
export interface Station {
  readonly id: number
  readonly x: number
  readonly z: number
  readonly yaw: number
}
export const STATIONS: readonly Station[] = (data as number[][]).map(([x, z, yaw], id) => ({ id, x: x!, z: z!, yaw: yaw! }))
/** Distance between two places of a dock, how many there are, and which of them have a bicycle to take. */
export const SLOT = 0.72
export const SLOTS = 10
export const TAKEN = [1, 3, 4, 7] as const

/** World place of a slot: the bicycles stand with the front wheel in the dock and the tail to the street. */
export function slotAt(s: Station, i: number): { x: number; z: number; yaw: number } {
  const along = (i - (SLOTS - 1) / 2) * SLOT
  const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)]
  return { x: s.x + along * cos + 0.35 * sin, z: s.z - along * sin + 0.35 * cos, yaw: s.yaw + Math.PI }
}
export const nearDock = (x: number, z: number): boolean => STATIONS.some((s) => Math.abs(s.x - x) < 5 && Math.abs(s.z - z) < 5)
