import type { Marksman } from '../combat/gun'
import type { Gang } from './fleet'

/**
 * Motochorros: two armed robbers on a small motorbike. They ride the streets like any traffic; when they come across
 * the player they slow down, the one behind fires a few shots and they are off at full speed.
 */
export const GANG_GUN: Marksman = { range: 24, every: 0.62, aim: 0.62, damage: [7, 12] }
export const PROWL = 9.5
export const ATTACK_SPEED = 5
export const GETAWAY = 18
/** How far round the passenger can turn to shoot (rad, from the nose). */
export const ARC = 2.1

export interface GangView {
  readonly distance: number
  /** Bearing of the player against the bike's heading (rad). */
  readonly bearing: number
  /** No wall in between. */
  readonly seen: boolean
  /** The player just fired or is pointing a gun at them. */
  readonly provoked: boolean
  readonly playerDown: boolean
}

/** One step of the robbers' plan. Returns the speed to ride at and whether the passenger pulls the trigger now. */
export function stepGang(g: Gang, w: GangView, dt: number, roll = Math.random): { cruise: number; fire: boolean } {
  g.recoil += dt
  const close = w.distance < GANG_GUN.range
  if (g.fleeing) return { cruise: GETAWAY, fire: false }
  if (g.shots === 0) {
    if (w.provoked && w.distance < 32) g.calm = 0
    else if (close) g.calm -= dt
    if (g.calm > 0 || !close || !w.seen || w.playerDown) return { cruise: PROWL, fire: false }
    if (!g.passenger) {
      // Nobody left to shoot: just get away.
      g.fleeing = true
      return { cruise: GETAWAY, fire: false }
    }
    g.shots = 3 + Math.floor(roll() * 3)
    g.shootIn = 0.55
  }
  if (w.playerDown || w.distance > GANG_GUN.range * 1.5 || !g.passenger) {
    g.shots = 0
    g.fleeing = true
    return { cruise: GETAWAY, fire: false }
  }
  g.shootIn -= dt
  if (g.shootIn > 0 || !w.seen || Math.abs(w.bearing) > ARC) return { cruise: ATTACK_SPEED, fire: false }
  g.shots--
  g.shootIn = GANG_GUN.every * (0.8 + roll() * 0.6)
  g.recoil = 0
  if (g.shots === 0) g.fleeing = true
  return { cruise: ATTACK_SPEED, fire: true }
}
