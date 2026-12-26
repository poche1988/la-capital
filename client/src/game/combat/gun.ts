import { create } from 'zustand'
import { Vector3 } from 'three'

/**
 * The player's revolver and the pure rules of shooting. Shots are hitscan: StreetFights resolves them against the
 * world and the people of the frame. Single-player for now; with multiplayer the server must decide hits and damage.
 */
export const ROUNDS = 6
export const FIRE_EVERY = 0.38
export const RELOAD_TIME = 1.67
export const GUN_RANGE = 110
/** After a shot from the hip the player keeps aiming this long. */
export const AIM_HOLD = 0.9
/** Bullets that miss still scare people this far away (m), and make armed thugs answer. */
export const ALARM_RANGE = 28
export const THUG_MAX_HEALTH = 60

export interface Shot {
  /** Ray. */
  readonly x: number
  readonly y: number
  readonly z: number
  readonly dx: number
  readonly dy: number
  readonly dz: number
}

export const gun = {
  drawn: false,
  /** Raised and pointing where the camera looks (held button, or just fired). */
  aiming: false,
  aimT: 0,
  /** Where the arms point: heading (yaw, +z forward) and pitch (+ down). */
  yaw: 0,
  pitch: 0,
  /** Legs against the chest while aiming: turned towards the walk by `legs`, stepping backwards if `back`. */
  legs: 0,
  back: false,
  cool: 0,
  rounds: ROUNDS,
  /** Seconds into a reload; < 0 when not reloading. */
  reloadT: -1,
  shotId: 0,
  reloadId: 0,
  /** Tip of the barrel, written by the avatar. */
  muzzle: new Vector3(),
  /** Shots fired by the player this frame. */
  shots: [] as Shot[],
}

/** Low-frequency copy for the HUD. */
export const useGunHud = create<{ drawn: boolean; aiming: boolean; rounds: number; reloading: boolean; hit: number }>(() => ({ drawn: false, aiming: false, rounds: ROUNDS, reloading: false, hit: 0 }))

export function publishGun(): void {
  const h = useGunHud.getState()
  const reloading = gun.reloadT >= 0
  if (h.drawn !== gun.drawn || h.aiming !== gun.aiming || h.rounds !== gun.rounds || h.reloading !== reloading)
    useGunHud.setState({ drawn: gun.drawn, aiming: gun.aiming, rounds: gun.rounds, reloading })
}

export function holster(): void {
  gun.drawn = gun.aiming = false
  gun.aimT = 0
  gun.reloadT = -1
}

export function startReload(): boolean {
  if (gun.reloadT >= 0 || gun.rounds === ROUNDS) return false
  gun.reloadT = 0
  gun.reloadId++
  return true
}

/** Pulls the trigger: 'shot', 'empty' (starts reloading) or null while the gun is not ready. */
export function trigger(): 'shot' | 'empty' | null {
  if (!gun.drawn || gun.cool > 0 || gun.reloadT >= 0) return null
  if (gun.rounds === 0) {
    startReload()
    return 'empty'
  }
  gun.rounds--
  gun.cool = FIRE_EVERY
  gun.aimT = AIM_HOLD
  gun.shotId++
  return 'shot'
}

/** Advances the timers; returns true on the frame a reload ends. */
export function stepTimers(dt: number): boolean {
  gun.cool = Math.max(0, gun.cool - dt)
  gun.aimT = Math.max(0, gun.aimT - dt)
  if (gun.reloadT < 0) return false
  gun.reloadT += dt
  if (gun.reloadT < RELOAD_TIME) return false
  gun.reloadT = -1
  gun.rounds = ROUNDS
  return true
}

/** Where a ray enters a standing person (an upright cylinder), and whether it is a head shot. */
export function hitPerson(s: Shot, x: number, z: number, floor: number, scale: number, radius = 0.3): { t: number; head: boolean } | null {
  const ox = s.x - x
  const oz = s.z - z
  const a = s.dx * s.dx + s.dz * s.dz
  if (a < 1e-9) return null
  const b = ox * s.dx + oz * s.dz
  const disc = b * b - a * (ox * ox + oz * oz - radius * radius)
  if (disc < 0) return null
  const t = (-b - Math.sqrt(disc)) / a
  if (t < 0) return null
  const height = (s.y + s.dy * t - floor) / scale
  if (height < 0 || height > 1.8) return null
  const head = height > 1.5
  // The head is narrower than the shoulders.
  if (head && Math.sqrt(ox * ox + oz * oz - (b * b) / a) > 0.17) return null
  return { t, head }
}

export function bulletDamage(head: boolean, roll: number): number {
  return head ? 150 : 38 + roll * 8
}

/** Chance that a thug hits the player: poor marksmen, worse from afar and against a moving target. */
export function thugAim(distance: number, speed: number): number {
  return Math.max(0.08, Math.min(0.75, 0.85 - distance * 0.03)) * (speed > 5 ? 0.45 : speed > 1 ? 0.7 : 1)
}

/** Officers settle a shove with their fists; they draw against a gun or from two stars up. */
export function policeDraw(stars: number, playerDrawn: boolean): boolean {
  return stars >= 2 || (stars >= 1 && playerDrawn)
}

/** How somebody other than the player shoots: preferred distance (m), seconds between shots, aim and damage. */
export interface Marksman {
  readonly range: number
  readonly every: number
  readonly aim: number
  readonly damage: readonly [number, number]
}
export const THUG_GUN: Marksman = { range: 13, every: 1.15, aim: 1, damage: [9, 15] }
/** Trained, so steadier; they come in pairs, so each one shoots less often. */
export const POLICE_GUN: Marksman = { range: 15, every: 1.6, aim: 1.15, damage: [8, 13] }

export interface AimTarget {
  readonly x: number
  readonly z: number
  readonly armed?: boolean
}

/** The person closest to the line of sight within `range` and the half-angle `cone`; armed people win ties. */
export function pickTarget<T extends AimTarget>(people: Iterable<T>, x: number, z: number, yaw: number, range: number, cone: number): T | null {
  let best: T | null = null
  let bestScore = Infinity
  for (const p of people) {
    const dx = p.x - x
    const dz = p.z - z
    const d = Math.hypot(dx, dz)
    if (d > range || d < 0.2) continue
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)))
    if (off > cone) continue
    const score = off * 12 + d * 0.25 - (p.armed ? 6 : 0)
    if (score < bestScore) [best, bestScore] = [p, score]
  }
  return best
}
