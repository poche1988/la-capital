/** Momentum between vehicles: who is heavier keeps going, and a blow off centre spins the other one round. */
export interface Shove {
  x: number
  z: number
  /** rad/s */
  spin: number
}
const BOUNCE = 0.18
/** Deceleration of a car pushed over the asphalt on its tyres (m/s²). */
const SCRUB = 8.5

/** Speeds along the normal after a hit at `closing` m/s: what the one hit gains and what the other loses. */
export function exchange(mine: number, theirs: number, closing: number): { gained: number; lost: number } {
  const j = (closing * (1 + BOUNCE)) / (mine + theirs)
  return { gained: j * mine, lost: j * theirs }
}

/** `nx`, `nz`: direction of the push; `rx`, `rz`: from the centre of the vehicle to where it was hit. */
export function push(s: Shove, gained: number, nx: number, nz: number, rx: number, rz: number, halfLength: number): void {
  s.x += nx * gained
  s.z += nz * gained
  // Same turning sense as `yaw`: heading (sin, cos), so a push to +x ahead of the centre turns it positive.
  s.spin = Math.max(-5, Math.min(5, s.spin + ((nx * rz - nz * rx) * gained) / (halfLength * halfLength * 0.9)))
}

export function slide(s: Shove, dt: number, grip = 1): void {
  const v = Math.hypot(s.x, s.z)
  const k = v > 0 ? Math.max(0, v - SCRUB * grip * dt) / v : 0
  s.x *= k
  s.z *= k
  s.spin *= Math.exp(-3.2 * dt)
  if (v * k < 0.05) s.x = s.z = 0
  if (Math.abs(s.spin) < 0.02) s.spin = 0
}
export const shoved = (s: Shove): boolean => s.x !== 0 || s.z !== 0 || s.spin !== 0
