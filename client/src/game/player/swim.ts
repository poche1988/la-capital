import { create } from 'zustand'

/**
 * Swimming as in San Andreas: floating costs nothing, swimming fast uses stamina, diving uses breath, and without
 * breath health goes until the player drowns. Being shut in a sunken car counts as diving.
 */
export interface Swim {
  on: boolean
  /** Feet below the surface (m). */
  deep: number
  /** Vertical speed, + up. */
  vy: number
  /** Head under water. */
  under: boolean
  /** The camera is under water too. */
  eye: boolean
  /** 0…1 of a lungful. */
  breath: number
  /** Until the next gasp costs health (s). */
  gasp: number
}
export const newSwim = (): Swim => ({ on: false, deep: 0, vy: 0, under: false, eye: false, breath: 1, gasp: 0 })

/** Shared with the avatar, the camera and the sound. */
export const swim = newSwim()

/** Feet below the surface when floating with the head out, and when standing no longer works. */
export const FLOAT = 1.42
export const START = 1.28
export const STOP = 1.08
/** Height of the mouth over the feet. */
export const MOUTH = 1.55
export const SWIM_SPEED = 2.6
export const SWIM_FAST = 4.6
export const DIVE_SPEED = 2.4

/** Whether somebody with their feet at `deep` below the surface, over water of that `depth`, swims. */
export function swims(was: boolean, deep: number, depth: number): boolean {
  return was ? depth > STOP && deep > 0.35 : depth > START && deep > START
}

/** One step up or down. `dive` +1 down, −1 up on purpose; returns the change of `deep`. */
export function swimStep(s: Swim, dive: number, depth: number, dt: number): number {
  const before = s.deep
  const rising = s.deep > FLOAT + 0.05
  // A body floats: it comes up by itself, unhurried, and bobs once there.
  const want = dive > 0 ? -DIVE_SPEED * dive : dive < 0 && rising ? DIVE_SPEED * 1.15 : Math.max(-3, Math.min(0.9, (s.deep - FLOAT) * 2.4))
  s.vy += (want - s.vy) * (1 - Math.exp(-(dive === 0 && !rising ? 6 : 4) * dt))
  s.deep = Math.max(0, s.deep - s.vy * dt)
  if (s.deep >= depth && s.vy < 0) s.vy = 0
  s.deep = Math.min(s.deep, depth)
  return s.deep - before
}

/** Uses or refills breath. Returns the health lost this step. */
export function breathe(s: Swim, under: boolean, lungs: number, dt: number): number {
  s.under = under
  if (!under) {
    s.breath = Math.min(1, s.breath + dt / 2.5)
    s.gasp = 0
    return 0
  }
  s.breath = Math.max(0, s.breath - dt / lungs)
  if (s.breath > 0) return 0
  s.gasp -= dt
  if (s.gasp > 0) return 0
  s.gasp = 1
  return 14
}

/** Low-frequency copy for the HUD (tenths of the bars). */
export const useBodyHud = create<{ breath: number; stamina: number; swimming: boolean; under: boolean }>(() => ({ breath: 1, stamina: 1, swimming: false, under: false }))
export function publishBody(stamina: number): void {
  const next = { breath: Math.round(swim.breath * 40) / 40, stamina: Math.round(stamina * 40) / 40, swimming: swim.on, under: swim.eye }
  const h = useBodyHud.getState()
  if (h.breath !== next.breath || h.stamina !== next.stamina || h.swimming !== next.swimming || h.under !== next.under) useBodyHud.setState(next)
}
