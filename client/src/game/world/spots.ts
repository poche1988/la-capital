import { onForecourt } from './fuel'
import data from './spots.json'

/** Workshops and stunt ramps, placed by tools/worldgen/spots.mjs. */
export interface Workshop {
  readonly name: string
  /** Middle of the door, at the end of an alley, and the way a car drives in. */
  readonly x: number
  readonly z: number
  readonly yaw: number
}
export interface Ramp {
  /** Middle of the lip, and the way it is taken. */
  readonly x: number
  readonly z: number
  readonly yaw: number
}
export const WORKSHOPS: readonly Workshop[] = data.workshops
export const RAMPS: readonly Ramp[] = data.ramps
/** The shed: half its width, depth and height. */
export const SHED = { half: 3.5, depth: 7.4, height: 3.5 } as const
export const RAMP = { length: 11.5, width: 4.6, height: 4.2 } as const

/** Along (from the lip, + past it) and across a ramp's run. */
export function onRun(r: Ramp, x: number, z: number): { along: number; aside: number } {
  const [dx, dz, s, c] = [x - r.x, z - r.z, Math.sin(r.yaw), Math.cos(r.yaw)]
  return { along: dx * s + dz * c, aside: dx * c - dz * s }
}
export const nearRamp = (x: number, z: number): boolean => RAMPS.some((r) => Math.abs(x - r.x) < 14 && Math.abs(z - r.z) < 14)

/** Run-ups, landings and forecourts are kept free of trees and lamps. */
export function keepClear(x: number, z: number): boolean {
  for (const w of WORKSHOPS) if (Math.abs(x - w.x) < 9 && Math.abs(z - w.z) < 9) return true
  for (const r of RAMPS) {
    if (Math.abs(x - r.x) > 90 || Math.abs(z - r.z) > 90) continue
    const { along, aside } = onRun(r, x, z)
    if (Math.abs(aside) < 5.5 && along > -82 && along < 72) return true
  }
  return onForecourt(x, z)
}
