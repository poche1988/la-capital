/**
 * Passers-by as solid people: they see the player coming and step aside, and nobody walks through anybody. The offset
 * from their route is all the state there is; it fades once the way is clear.
 */
export interface Sidestep {
  x: number
  z: number
  vx: number
  vz: number
  /** Seconds until they can be bumped into again. */
  calm: number
}
export const newSidestep = (): Sidestep => ({ x: 0, z: 0, vx: 0, vz: 0, calm: 0 })

/** Two bodies side by side (m), how far ahead they notice somebody, and how far they step aside. */
export const SHOULDERS = 0.56
const NOTICE = 3.2
const ASIDE = 0.62
/** From this speed (m/s) a collision makes them stumble; from the second one it knocks them over. */
export const STUMBLE = 3.4
export const TOPPLE = 6

/**
 * `x`, `z`: where the route has them; `yaw`: where they are going. `me`: the player and their speed. Returns the speed
 * of a collision this frame, or 0.
 */
export function stepAside(s: Sidestep, x: number, z: number, yaw: number, me: { x: number; z: number; vx: number; vz: number }, dt: number): number {
  s.calm = Math.max(0, s.calm - dt)
  const dx = x + s.x - me.x
  const dz = z + s.z - me.z
  const d = Math.hypot(dx, dz)
  let [wantX, wantZ] = [0, 0]
  if (d < NOTICE) {
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)]
    // In their way, or the player coming at them.
    const ahead = -(dx * fx + dz * fz) / (d || 1)
    const coming = (me.vx * dx + me.vz * dz) / (d || 1)
    if (ahead > 0.2 || coming > 0.6) {
      const side = dx * fz - dz * fx >= 0 ? 1 : -1
      const k = ASIDE * (1 - Math.max(0, d - 0.9) / (NOTICE - 0.9)) * side
      wantX = fz * k
      wantZ = -fx * k
    }
  }
  // A critically damped spring: quick to step aside, unhurried to come back.
  const w = d < NOTICE ? 7 : 2.2
  s.vx += ((wantX - s.x) * w * w - 2 * w * s.vx) * dt
  s.vz += ((wantZ - s.z) * w * w - 2 * w * s.vz) * dt
  s.x += s.vx * dt
  s.z += s.vz * dt
  const [ex, ez] = [x + s.x - me.x, z + s.z - me.z]
  const gap = Math.hypot(ex, ez)
  if (gap >= SHOULDERS) return 0
  const [nx, nz] = gap > 1e-3 ? [ex / gap, ez / gap] : [Math.cos(yaw), -Math.sin(yaw)]
  s.x += nx * (SHOULDERS - gap)
  s.z += nz * (SHOULDERS - gap)
  const speed = Math.max(0, me.vx * nx + me.vz * nz)
  s.vx += nx * speed * 0.35
  s.vz += nz * speed * 0.35
  if (s.calm > 0 || speed < 0.5) return 0
  s.calm = 1.2
  return speed
}
