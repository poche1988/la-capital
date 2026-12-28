/**
 * Leaving the ground: over the top of a ramp or the brow of a hill the car keeps the vertical speed it had, and gravity
 * brings it back, unhurried, as in every game with ramps. Speeds are absolute (ground of the place + height over it), because a hill counts too.
 */
export const GRAVITY = 12.5
/** Vertical speed (m/s) the suspension takes up before the wheels leave the ground. */
const TRAVEL = 1.5
/** Seconds without touching anything before it counts as a jump: joints and kerbs are not. */
const LOOSE = 0.07

export interface Flight {
  /** Vertical speed (m/s, world). */
  vy: number
  air: boolean
  /** Seconds off the ground. */
  t: number
}
export const newFlight = (): Flight => ({ vy: 0, air: false, t: 0 })

/**
 * After moving: `contact` with something to stand on, whose height changed at `climb` m/s under the car.
 * Returns the speed of the blow when it lands, 0 otherwise.
 */
export function ride(f: Flight, contact: boolean, climb: number, dt: number): number {
  if (f.air) {
    f.t += dt
    if (!contact) return 0
    const blow = Math.max(0, climb - f.vy)
    f.air = false
    f.t = 0
    f.vy = Math.max(-12, Math.min(12, climb))
    return blow
  }
  if (contact && f.vy - climb <= TRAVEL + GRAVITY * dt) {
    f.t = 0
    // The slope is felt over a few frames: one kink between two facets of the ground does not launch anybody.
    f.vy += (Math.max(-12, Math.min(12, climb)) - f.vy) * (1 - Math.exp(-16 * dt))
    return 0
  }
  f.t += dt
  if (contact || f.t > LOOSE) f.air = true
  return 0
}

/** Condition lost landing at `blow` m/s: cars take a two-metre drop without complaint. */
export const landingCost = (blow: number): number => (blow < 11 ? 0 : (blow - 11) * 16)

/** Falling on foot: harm from the speed of the landing. Three metres hurt nobody. */
export const footCost = (speed: number): number => (speed < 14 ? 0 : (speed - 13) * 5.2)
