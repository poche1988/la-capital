/** What a fighter can throw, and what it does. Shared by the player and everybody else on the street. */
export type MoveName = 'jab' | 'cross' | 'kick' | 'flying' | 'stab' | 'slash'

export interface Move {
  /** Seconds it lasts, and when it lands. */
  readonly time: number
  readonly impact: number
  readonly damage: readonly [base: number, extra: number]
  readonly range: number
  /** Knocks people off their feet, and gets through a guard. */
  readonly heavy: boolean
}
export const MOVES: Readonly<Record<MoveName, Move>> = {
  jab: { time: 0.44, impact: 0.18, damage: [10, 4], range: 1.6, heavy: false },
  cross: { time: 0.5, impact: 0.2, damage: [14, 4], range: 1.65, heavy: false },
  kick: { time: 0.7, impact: 0.3, damage: [20, 6], range: 1.95, heavy: true },
  flying: { time: 0.72, impact: 0.24, damage: [22, 6], range: 2.15, heavy: true },
  stab: { time: 0.5, impact: 0.2, damage: [27, 8], range: 1.75, heavy: false },
  slash: { time: 0.42, impact: 0.17, damage: [20, 8], range: 1.7, heavy: false },
}
/** Part of a move after which the next one may start, and how long a combination waits for it. */
const OPEN = 0.68
export const COMBO_WAIT = 0.55

/** The move that follows `last`, thrown `since` seconds after it started; null while it is too early. */
export function nextMove(last: MoveName | null, since: number, running: boolean): MoveName | null {
  if (last && since < MOVES[last].time * OPEN) return null
  if (running) return 'flying'
  if (!last || since > MOVES[last].time + COMBO_WAIT) return 'jab'
  return last === 'jab' ? 'cross' : last === 'cross' ? 'kick' : 'jab'
}

/** With a knife: a thrust, then a slash. */
export function nextCut(last: MoveName | null, since: number): MoveName | null {
  if (last && since < MOVES[last].time * OPEN) return null
  return last === 'stab' && since < MOVES.stab.time + COMBO_WAIT ? 'slash' : 'stab'
}
export const isCut = (move: MoveName): boolean => move === 'stab' || move === 'slash'

/** Speed (m/s) from which a blow becomes a flying kick. */
export const CHARGE = 6.4
/** Seconds after raising the guard in which a blow is turned against whoever threw it. */
export const PARRY = 0.24
/** How long a dodge lasts, and the part of it nothing touches. */
export const DODGE = 0.5
export const UNTOUCHABLE = 0.36
const FRONT = 1.25

export type Outcome = 'hit' | 'blocked' | 'parried' | 'dodged'
/** What becomes of a blow coming from `off` radians off the way the defender looks. */
export function defend(d: { guard: number; dodge: number }, off: number, heavy: boolean): Outcome {
  if (d.dodge < UNTOUCHABLE) return 'dodged'
  if (d.guard < 0 || Math.abs(off) > FRONT) return 'hit'
  if (d.guard < PARRY) return 'parried'
  return heavy ? 'hit' : 'blocked'
}
export const BLOCKED = 0.2

/** Foot of a front kick at `t` seconds: how far ahead and how high, and how much the leg leaves its walk. */
export function kickAt(t: number, move: Move): { ahead: number; up: number; weight: number } {
  const s = (a: number, b: number): number => {
    const c = Math.min(1, Math.max(0, (t - a) / (b - a)))
    return c * c * (3 - 2 * c)
  }
  const lift = s(0, move.impact * 0.65)
  const out = s(move.impact * 0.6, move.impact)
  const back = s(move.impact + 0.08, move.time * 0.85)
  return { ahead: 0.16 + 0.82 * out * (1 - back), up: 0.1 + 0.55 * lift * (1 - back) + 0.38 * out * (1 - back), weight: lift * (1 - s(move.time * 0.7, move.time)) }
}
