import type { Object3D } from 'three'
import { create } from 'zustand'
import { combat } from '../combat/combat'
import { holster } from '../combat/gun'
import { playerRig } from '../player/rig'
import { boarding } from '../vehicle/fleet'
import { newGlide } from './glider'

/** Where the paramotor waits: on the grass beside the café by the lake of the Parque Independencia. */
export const HOME = { x: -2600, z: 866, yaw: 4.19 } as const
/** How close to it one straps in, and for how long. */
const REACH = 2.8
export const STRAP = 0.9
/** Left further away than this it goes back to the café. */
const LOST = 420

export const fly = {
  on: false,
  /** Seconds since strapping in. */
  t: 0,
  glide: newGlide(),
  /** Feet over the ground of the place (m), and ground height there. */
  height: 0,
  /** Where the engine and the wing lie while nobody wears them. */
  rest: { x: HOME.x as number, y: 0, z: HOME.z as number, yaw: HOME.yaw as number },
  /** Root of the player's figure, which carries the gear. */
  mount: null as Object3D | null,
  /** Turns of the propeller (rad). */
  spin: 0,
}

/** Off the ground for good: nobody on the street can reach the player. */
export const aloft = (): boolean => fly.on && fly.glide.phase === 'air' && fly.height > 2.6

/** Low-frequency copy for the HUD. */
export const useFlyHud = create<{ near: boolean; on: boolean; air: boolean; metres: number; kmh: number }>(() => ({ near: false, on: false, air: false, metres: 0, kmh: 0 }))

export const nearGlider = (): boolean => !fly.on && boarding.phase === 'none' && Math.hypot(playerRig.position.x - fly.rest.x, playerRig.position.z - fly.rest.z) < REACH && Math.abs(playerRig.position.y - fly.rest.y) < 1.6

/** Takes the gear off where the player stands (or sends it back to the café: `lost`). */
export function unstrap(lost = false): void {
  const { x, y, z } = playerRig.position
  const { yaw } = fly.glide
  Object.assign(fly.rest, lost ? { ...HOME, y: 0 } : { x: x - Math.sin(yaw) * 0.6, y, z: z - Math.cos(yaw) * 0.6, yaw })
  fly.on = false
  fly.height = 0
}

/** E beside the paramotor, or with it on. True when the key was for this. */
export function flyInteract(): boolean {
  if (fly.on) {
    if (fly.glide.phase === 'air') combat.note = { text: 'Primero aterrizá: soltá el gas y frená con S cerca del piso', until: performance.now() + 2600 }
    else unstrap()
    return true
  }
  if (!nearGlider() || combat.player.downT >= 0 || combat.player.fall) return false
  fly.on = true
  fly.t = 0
  fly.glide = newGlide(fly.rest.yaw)
  holster()
  return true
}

/** The café looks after it: once the player is far away it is back there. */
export function fetchBack(): void {
  if (!fly.on && Math.hypot(playerRig.position.x - fly.rest.x, playerRig.position.z - fly.rest.z) > LOST) Object.assign(fly.rest, { ...HOME, y: 0 })
}
