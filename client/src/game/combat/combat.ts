/**
 * Street fights and road accidents: shared mutable state plus the pure rules (hit cones, car impacts, damage).
 * Single-player for now; when multiplayer lands, damage and knockouts must be decided by the server.
 */

import { create } from 'zustand'
import type { Human } from '../player/humans'
import type { Look } from '../people/looks'
import { tools } from './tools'
import { MOVES, nextCut, nextMove, type MoveName } from './moves'

import type { Club } from '../player/clubKit'
import type { Trespass } from '../social/defend'
export type { Club }

/** Low-frequency copy for the HUD: written only when the rounded health or the banner changes. */
export const useCombatHud = create<{ health: number; banner: string; note: string }>(() => ({ health: 100, banner: '', note: '' }))

/** A pedestrian close enough to the player to be punched or run over, published every frame by the crowd. */
export interface NearbyPed {
  id: string
  x: number
  z: number
  heading: number
  /** Walk-cycle phase (0..1) so a knocked-down walker starts from the pose it was drawn in. */
  phase: number
  /** Who they are and what they wear; worked out from the id when missing. */
  look?: Look
  female?: boolean
  build?: number
  scale: number
  shirt: string
  club: Club | null
  /** Looks like trouble and carries a gun (player/cast: 'thug'). */
  thug?: boolean
  /** The group they are standing with, when it is one that talks. */
  company?: string
  /** One of the lads of the club on the corner. */
  barra?: boolean
}

/** Someone put on the street by another system: a driver yanked out of a car, or an officer out of a patrol car. */
export interface Spawned {
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly shirt: string
  readonly cop: boolean
  readonly club?: Club
  /**
   * thrown: flies off as a ragdoll and gets up later if they can; held: in the player's hands until
   * `boarding.victim.throw`; fight: goes for the player; ally: comes to their aid.
   */
  readonly start: 'thrown' | 'held' | 'fight' | 'ally'
  /** The figure in the vehicle, whose place and pose the one on the street takes over. */
  readonly from?: Human
  /** One of the robbers on motorbikes: which of the two looks. */
  readonly chorro?: number
  /** Health lost, and whether the player caused it. */
  readonly harm?: number
  readonly byPlayer?: boolean
  readonly vx: number
  readonly vy?: number
  readonly vz: number
}

export const PLAYER_MAX_HEALTH = 100
export const COP_MAX_HEALTH = 70
export const PED_MAX_HEALTH = 34
/** Half-angle of a blow. */
export const PUNCH_CONE = 0.75
/** A walker taken out of the crowd comes back on its route after this long (seconds), out of sight. */
export const RESPAWN_AFTER = 60

export const combat = {
  player: {
    health: PLAYER_MAX_HEALTH,
    /** Seconds since the current punch started; < 0 when not punching. */
    punchT: -1,
    /** What they are throwing, or threw last, and seconds since it started. */
    move: null as MoveName | null,
    moveT: 9,
    /** Seconds with the guard up (< 0: down), and since the last dodge started. */
    guardT: -1,
    dodgeT: 9,
    /** 0 at ease … 1 fists up; and whether the feet go backwards. */
    stance: 0,
    backwards: false,
    /** Push of the last blow, for the controller to take up. */
    knock: { x: 0, z: 0 },
    /** Seconds since a jump started and since a landing that is worth showing. */
    jumpT: 9,
    landT: 9,
    /** On the way over a wall: 0…1, and the edge the hands hold (world, over the ground). */
    climb: null as { k: number; x: number; y: number; z: number; yaw: number } | null,
    /** Seconds since the player was last hit (drives the flinch and health regeneration). */
    hurtT: 99,
    /** Seconds spent knocked out; < 0 when standing. */
    downT: -1,
    /** Thrown off a motorbike: a ragdoll until it settles (`stand` null), then getting up at `stand`. */
    fall: null as { vx: number; vy: number; vz: number; from: Human | null; harm: number; stand: { x: number; z: number; yaw: number } | null; shift?: { x: number; z: number } } | null,
    /** Seconds since the last roll after a high jump. */
    rollT: 99,
    facing: 0,
    /** Increments on every punch so the avatar restarts the clip. */
    punchId: 0,
  },
  /** Walkers near the player this frame (not including peds that left the crowd). */
  nearby: [] as NearbyPed[],
  /** Standing pedestrians controlled by the fight system (fighters, runners), for aiming. */
  actors: [] as { x: number; z: number; armed?: boolean }[],
  /** Pedestrians lying on the ground (hips position). */
  downed: [] as { x: number; z: number }[],
  /** Walker ids that left the crowd (fighting, fleeing, knocked down) with the time they may return. */
  removed: new Map<string, number>(),
  /** Passers-by the player has just run into, and how fast. */
  bumped: [] as { id: string; vx: number; vz: number; speed: number }[],
  /** Lads of a club who go for the player this frame, by id. */
  riled: [] as string[],
  /** The player is painting the walls of the other club (Graffiti says so every frame; StreetFights sends its people). */
  trespass: null as Trespass | null,
  /** People to put on the street this frame (StreetFights takes them). */
  spawns: [] as Spawned[],
  /** How many the player has knocked out, and how many of their own have come to help, since the game started. */
  felled: 0,
  allies: 0,
  /** Officers on foot standing within 40 m of the player. */
  copsNear: 0,
  /** Whoever is squaring up to the player at arm's length or little more. */
  foe: null as { x: number; z: number; dist: number } | null,
  /** Seconds everything holds still when a good blow lands. */
  freeze: 0,
  /** Seconds the camera keeps shaking. */
  shake: 0,
  /** HUD message (knockout) and when it expires (performance.now()). */
  banner: { text: '', until: 0 },
  /** Small message that does not cover the game (stunts, the workshop). */
  note: { text: '', until: 0 },
}

/** True when (bx, bz) is within `range` of (ax, az) and inside the half-angle `cone` around `facing` (yaw, +z forward). */
export function inFront(ax: number, az: number, facing: number, bx: number, bz: number, range: number, cone: number): boolean {
  const dx = bx - ax
  const dz = bz - az
  const d = Math.hypot(dx, dz)
  if (d > range) return false
  if (d < 0.35) return true
  const dot = (dx * Math.sin(facing) + dz * Math.cos(facing)) / d
  return dot >= Math.cos(cone)
}

/** Car footprint in its own frame: forward = (sin yaw, cos yaw). Returns how far in front of the centre the point is, or null if outside. */
export function carContact(car: { x: number; z: number; yaw: number }, x: number, z: number, halfWidth = 1.05, halfLength = 2.35): number | null {
  const dx = x - car.x
  const dz = z - car.z
  const along = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw)
  const side = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw)
  if (Math.abs(along) > halfLength + 0.3 || Math.abs(side) > halfWidth + 0.3) return null
  return along
}

/** Launch velocity for a pedestrian hit at `speed` m/s by a car heading `yaw`: thrown forward, up and a little aside. */
export function impactVelocity(yaw: number, speed: number, sideJitter: number): { x: number; y: number; z: number } {
  const s = Math.abs(speed)
  const dir = Math.sign(speed) || 1
  const fx = Math.sin(yaw) * dir
  const fz = Math.cos(yaw) * dir
  const forward = s * 0.85
  const lift = Math.min(9, 1.5 + s * 0.32)
  return { x: fx * forward + Math.cos(yaw) * sideJitter, y: lift, z: fz * forward - Math.sin(yaw) * sideJitter }
}

/** Health a blow costs. */
export const blowDamage = (move: MoveName, roll: number): number => Math.round(MOVES[move].damage[0] + roll * MOVES[move].damage[1])

/** Fans stick up for their own club; everyone else mostly runs. */
export function reactsByFighting(club: Club | null, roll: number): boolean {
  return roll < (club ? 0.8 : 0.4)
}

/** Rival fans square up from further away (they walk over); two ordinary pedestrians only when they are close. */
export const RIVAL_BRAWL_RANGE = 18
export const STREET_BRAWL_RANGE = 7
export const STREET_BRAWL_CHANCE = 0.15

/**
 * Picks two pedestrians to start a fight near the player, or null. Fans keep the peace unless
 * one of the lads of the corner is there with a rival; otherwise, with probability
 * STREET_BRAWL_CHANCE (`roll`), any two people standing close together.
 */
export function pickBrawl(peds: readonly NearbyPed[], px: number, pz: number, radius: number, roll: number): [NearbyPed, NearbyPed] | null {
  // Friends having mate or a game do not come to blows.
  const near = peds.filter((p) => (p.barra || !p.id.startsWith('social')) && Math.hypot(p.x - px, p.z - pz) < radius)
  for (const a of near) {
    if (!a.club) continue
    for (const b of near) if (b.club && b.club !== a.club && (a.barra || b.barra) && Math.hypot(a.x - b.x, a.z - b.z) < RIVAL_BRAWL_RANGE) return [a, b]
  }
  if (roll >= STREET_BRAWL_CHANCE) return null
  for (let i = 0; i < near.length; i++) {
    for (let j = i + 1; j < near.length; j++) {
      const a = near[i]!
      const b = near[j]!
      if (!a.club && !b.club && Math.hypot(a.x - b.x, a.z - b.z) < STREET_BRAWL_RANGE) return [a, b]
    }
  }
  return null
}

export function hurtPlayer(amount: number, knockout = 'TE DESMAYASTE'): void {
  const p = combat.player
  if (p.downT >= 0) return
  p.health = Math.max(0, p.health - amount)
  p.hurtT = 0
  combat.shake = Math.max(combat.shake, 0.18)
  if (p.health === 0) {
    p.downT = 0
    p.punchT = -1
    combat.banner = { text: knockout, until: performance.now() + 3500 }
  }
}

/** Throws the next blow of the combination, if the last one is far enough along. */
export function queuePunch(running = false): boolean {
  const p = combat.player
  if (p.downT >= 0) return false
  const move = tools.held === 'knife' ? nextCut(p.move, p.moveT) : nextMove(p.move, p.moveT, running)
  if (!move) return false
  p.punchT = p.moveT = 0
  p.move = move
  p.punchId++
  return true
}
