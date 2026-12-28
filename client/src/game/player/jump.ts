/**
 * Jumping and climbing, decided apart from the physics so that they can be tested. A jump forgives: it still counts a
 * moment after the edge, or pressed a moment before landing; it goes higher from a run and with the key held; and it
 * falls faster than it rises, so it feels light going up and firm coming down.
 */
export const COYOTE = 0.12
export const BUFFER = 0.15
const STANDING = 7.3
const RUNNING = 8.3
const RISE = 22
const FALL = 31
/** What is left of the rise when the key is let go early. */
const CUT = 0.5

export interface Jumper {
  /** Seconds since the feet were on the ground, and since the key was pressed. */
  air: number
  asked: number
  rising: boolean
}
export const newJumper = (): Jumper => ({ air: 9, asked: 9, rising: false })

/** Speed upwards after this step. `asked`: pressed now; `held`: still down; `pace`: speed over the ground. */
export function stepJump(j: Jumper, vy: number, c: { grounded: boolean; asked: boolean; held: boolean; pace: number; able: boolean }, dt: number): { vy: number; jumped: boolean } {
  j.air = c.grounded ? 0 : j.air + dt
  j.asked = c.asked ? 0 : j.asked + dt
  if (c.grounded && vy <= 0) j.rising = false
  let jumped = false
  if (c.able && j.asked < BUFFER && j.air < COYOTE && !j.rising) {
    vy = STANDING + (RUNNING - STANDING) * Math.min(1, Math.max(0, c.pace - 2) / 5)
    j.rising = jumped = true
    j.asked = j.air = 9
  }
  if (j.rising && !c.held && vy > 0) {
    vy *= CUT
    j.rising = false
  }
  return { vy: vy - (vy > 0 ? RISE : FALL) * dt, jumped }
}

/** How fast the legs change the speed: quick off the mark, a couple of steps to stop, hardly anything in the air. */
export const grip = (grounded: boolean, pushing: boolean, turning: boolean): number => (!grounded ? 2.6 : !pushing ? 9 : turning ? 7.5 : 12)

/** Lowest and highest edge one can get on top of (m over the feet). */
export const CLIMB_MIN = 0.42
export const CLIMB_MAX = 2.35
/** Seconds it takes: a hop over a low wall, or pulling oneself up. */
export const climbTime = (height: number): number => 0.3 + 0.24 * Math.max(0, height - 0.4)

/** Where the feet are at `k` 0…1 of a climb: up first, then over. */
export function climbAt(k: number): { up: number; ahead: number } {
  const s = (v: number): number => {
    const c = Math.min(1, Math.max(0, v))
    return c * c * (3 - 2 * c)
  }
  return { up: s(k / 0.72), ahead: s((k - 0.45) / 0.55) }
}
