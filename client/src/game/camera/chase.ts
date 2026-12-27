/** Wraps an angle difference into [-π, π) so the camera turns the short way round. */
export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2))
}

/**
 * Camera yaw that sits behind the car, also when reversing (the camera direction is focus → eye,
 * the car's forward is (sin yaw, cos yaw)).
 */
export function chaseYaw(carYaw: number): number {
  return carYaw + Math.PI
}

/** Extra room behind a car, as a factor of the distance the player chose on foot. */
export const CAR_ROOM = 1.42

/**
 * Bird's-eye view while driving, in the manner of the old top-down games: nearly straight down, higher the faster the
 * car goes, looking a little ahead of it. `k` 0 street view … 1 aerial.
 */
export function aerialView(k: number, speed: number, distance: number, pitch: number): { distance: number; pitch: number; lead: number } {
  const e = k * k * (3 - 2 * k)
  const height = 13 + distance * 2 + Math.min(26, Math.abs(speed)) * 0.75
  return { distance: distance + (height - distance) * e, pitch: pitch + (AERIAL_PITCH - pitch) * e, lead: Math.min(9, Math.max(-3, speed * 0.4)) * e }
}
export const AERIAL_PITCH = 1.42

/**
 * Follows a point that sometimes jumps (from the feet to the middle of the car and back): the jump is kept as an
 * offset that fades, so the view glides. Jumps longer than `snap` (waking up elsewhere) are cuts.
 */
export function createGlide(rate = 3.6, snap = 14) {
  let known = false
  let lx = 0
  let ly = 0
  let lz = 0
  const off = { x: 0, y: 0, z: 0 }
  return (goal: { x: number; y: number; z: number }, dt: number): { x: number; y: number; z: number; cut: boolean } => {
    const dx = lx - goal.x
    const dy = ly - goal.y
    const dz = lz - goal.z
    const jump = Math.hypot(dx, dy, dz)
    const cut = !known || jump > snap
    if (cut) off.x = off.y = off.z = 0
    else if (jump > Math.max(0.3, 50 * dt)) {
      off.x += dx
      off.y += dy
      off.z += dz
    }
    known = true
    lx = goal.x
    ly = goal.y
    lz = goal.z
    const keep = Math.exp(-rate * dt)
    off.x *= keep
    off.y *= keep
    off.z *= keep
    return { x: goal.x + off.x, y: goal.y + off.y, z: goal.z + off.z, cut }
  }
}
