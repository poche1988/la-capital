import type { Water } from '../realWorld/waterField'
import { GRAVITY } from './flight'

/**
 * Vehicles in the water, after the `percentSubmerged` of San Andreas: a car floats with most of its body under, water
 * gets in, the nose goes down with the weight of the engine and it sinks. Shallow water only slows it down.
 */
export interface Flood {
  /** 0 dry … 1 full of water. */
  water: number
  /** The engine swallowed water: it does not start again. */
  drowned: boolean
  /** Seconds lying on the bottom, full. */
  sunk: number
  /** How deep the wheels are (m), and whether they touch the bottom. */
  draft: number
  aground: boolean
}
export const newFlood = (): Flood => ({ water: 0, drowned: false, sunk: 0, draft: 0, aground: true })

export interface Hull {
  /** From the wheels to the roof (m). */
  readonly height: number
  /** Share of the height under water when it floats, empty. Above 1 it does not float at all. */
  readonly submerged: number
  /** Seconds until it is full. */
  readonly fills: number
  /** Depth at which the air intake goes under (m). */
  readonly intake: number
}

/** Past this draft the wheels hardly touch, and the driver swims out instead of stepping out. */
export const AFLOAT = 0.55

/** Vertical speed after `dt`, with the flooding brought up to date. `draft`: how far the wheels are below the surface. */
export function floatStep(f: Flood, hull: Hull, draft: number, vy: number, dt: number): number {
  f.draft = Math.max(0, draft)
  if (draft <= 0) {
    // Out again: it drains, but the engine stays dead.
    f.water = Math.max(0, f.water - dt * 0.25)
    f.sunk = 0
    return vy - GRAVITY * dt
  }
  const under = Math.min(1, draft / hull.height)
  if (draft > hull.intake) f.drowned = true
  if (draft > AFLOAT * 0.8) f.water = Math.min(1, f.water + (dt * Math.max(0.35, under)) / hull.fills)
  // Full, what lift is left only slows the way down.
  const lift = (under / hull.submerged) * (1 - f.water) + under * 0.6 * f.water
  const next = vy + GRAVITY * (Math.min(2.2, lift) - 1) * dt
  f.sunk = f.water >= 1 ? f.sunk + dt : 0
  return next * Math.exp(-(1.2 + 3.4 * under) * dt)
}

/** Speed kept after `dt` of pushing water aside. */
export const wade = (draft: number, height: number, dt: number): number => Math.exp(-Math.min(1, Math.max(0, draft) / height) * 3.4 * dt)

/** How much of the engine and of the steering reaches the ground. */
export function traction(f: Flood): number {
  if (f.draft <= 0) return 1
  if (f.drowned) return 0
  return f.aground ? Math.max(0.25, 1 - f.draft / (AFLOAT * 1.6)) : 0.12
}

/** Nose-down angle as a slope (rise per metre). */
export const trim = (f: Flood): number => (f.aground || f.draft < AFLOAT * 0.6 ? 0 : -0.1 - 0.62 * f.water)

export const draftOf = (w: Water | null, y: number): number => (w ? w.surface - y : 0)
