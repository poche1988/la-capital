import { MOVES, type MoveName } from './moves'

/**
 * How somebody without a gun fights: they do not walk up and trade blows. They keep their distance, circle, come in when
 * it is their turn, throw one to three, and get out; the better ones cover up or step back when a fist is on its way.
 */
export type Plan = 'circle' | 'close' | 'strike' | 'guard' | 'back'

export interface Brawler {
  plan: Plan
  /** Seconds left of the plan, and which way they circle. */
  left: number
  way: number
  /** Blows still to come in this rush, the current one, and seconds into it (< 0: not yet). */
  blows: number
  move: MoveName
  t: number
  /** Already had their one chance to see the blow on its way. */
  seen: boolean
  /** 0 a frightened passer-by … 1 a trained officer. */
  readonly nerve: number
}
export const newBrawler = (nerve: number, way = 1): Brawler => ({ plan: 'circle', left: 0.3, way, blows: 0, move: 'cross', t: -1, seen: false, nerve })

export interface Ring {
  readonly dist: number
  /** The other one is throwing something at them right now. */
  readonly threatened: boolean
  /** Few enough are at it already. */
  readonly turn: boolean
}
/** Where they stand while circling, and how close a rush has to get. */
export const RING = 2.35
export const CLOSE = 1.15
/** At most this many go for the same person at once. */
export const AT_ONCE = 2

const between = (a: number, b: number, k: number): number => a + (b - a) * k

/** Advances the plan; says 'throw' on the step a blow starts. `roll` gives numbers 0…1. */
export function stepBrawler(b: Brawler, r: Ring, roll: () => number, dt: number): 'throw' | null {
  b.left -= dt
  if (b.plan === 'strike') {
    if (b.t >= 0) {
      b.t += dt
      if (b.t < MOVES[b.move].time * 1.12) return null
      b.t = -1
      b.blows--
    }
    if (b.blows <= 0 || r.dist > CLOSE + 1) {
      Object.assign(b, { plan: 'back', left: between(0.35, 0.7, roll()), blows: 0 })
      return null
    }
    b.move = b.move === 'jab' ? 'cross' : b.nerve > 0.5 && b.blows === 1 && roll() < 0.4 ? 'kick' : 'jab'
    b.t = 0
    return 'throw'
  }
  if (r.threatened && b.plan !== 'guard' && b.plan !== 'back' && r.dist < 2.3) {
    const caught = !b.seen && roll() < 0.12 + 0.5 * b.nerve
    b.seen = true
    if (caught) {
      const cover = roll() < 0.6
      Object.assign(b, cover ? { plan: 'guard', left: between(0.45, 0.8, roll()) } : { plan: 'back', left: 0.4 })
      return null
    }
  } else if (!r.threatened) b.seen = false
  if (b.plan === 'close' && r.dist < CLOSE + 0.12) {
    Object.assign(b, { plan: 'strike', t: -1, move: 'cross', blows: 1 + Math.floor(roll() * (1.4 + 1.6 * b.nerve)) })
    return null
  }
  if (b.left > 0) return null
  if (b.plan === 'close') Object.assign(b, { plan: 'circle', left: 0.4 })
  else if (r.turn && roll() < 0.45 + 0.4 * b.nerve) Object.assign(b, { plan: 'close', left: 2.2 })
  else Object.assign(b, { plan: 'circle', left: between(0.5, 1.2, roll()), way: roll() < 0.35 ? -b.way : b.way })
  return null
}

/** Speed ahead (+ towards the other one) and sideways for the plan. */
export function footwork(b: Brawler, dist: number): { ahead: number; aside: number } {
  if (b.plan === 'close') return { ahead: Math.min(4.2, Math.max(0, dist - CLOSE) * 9), aside: 0 }
  if (b.plan === 'strike') return { ahead: dist > CLOSE ? 1.6 : 0, aside: 0 }
  if (b.plan === 'back') return { ahead: dist < RING + 0.4 ? -2.3 : 0, aside: 0.5 * b.way }
  if (b.plan === 'guard') return { ahead: dist < 1 ? -0.8 : 0, aside: 0 }
  // Coming from afar they run; near the ring they settle on it.
  return { ahead: Math.max(-1.6, Math.min(3.6, (dist - RING) * 2)), aside: dist < RING + 1.2 ? 1.15 * b.way : 0 }
}
