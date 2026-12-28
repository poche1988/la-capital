import { newCondition, type Condition } from './condition'
import { newDamage } from './damage'
import { newFlight, type Flight } from './flight'
import { newFlood, type Flood } from './floating'
import type { Shove } from './shove'
import { Vector3, type Group } from 'three'
import type { Human, LimbName } from '../player/humans'
import { create } from 'zustand'
import { createCar, type CarState } from './dynamics'
import { VEHICLES, type VehicleKind, type VehicleSpec } from './kinds'
import { newDriver, type Driver } from './driver'
import { newAhead, type Ahead } from './traffic'
import { laneOf, type RoadGraph, type Trip } from './roadGraph'

/**
 * Every vehicle in the scene: the player's 4x4, ambient traffic, parked and abandoned cars, patrol cars. React only
 * hears about spawns and despawns (`useFleet`); the per-frame state lives in `fleet.live`, mutated in useFrame.
 */
export type Role = 'parked' | 'traffic' | 'player' | 'police'
export type Occupant = 'none' | 'npc' | 'player' | 'cop'

export interface FleetEntry {
  readonly id: number
  readonly kind: VehicleKind
  readonly paint: string
  readonly x: number
  /** Height over the ground (on a bridge). */
  readonly y?: number
  readonly z: number
  readonly yaw: number
  readonly role: Role
  readonly gang?: boolean
  /** A patrol car parked across the street to stop the player. */
  readonly block?: boolean
  /** Traffic: its drive through the streets, which grows ahead of it. */
  readonly route?: { readonly trip: Trip; readonly speed: number }
}

export interface LiveVehicle {
  readonly id: number
  readonly spec: VehicleSpec
  role: Role
  occupant: Occupant
  /** Shirt of the NPC or officer at the wheel. */
  driverShirt: string
  x: number
  y: number
  /** Rise per metre of the ramp it is on. */
  slope: number
  z: number
  readonly car: CarState
  readonly damage: ReturnType<typeof newDamage>
  readonly condition: Condition
  readonly flood: Flood
  readonly flight: Flight
  readonly shove: Shove
  /** Traffic: seconds the driver has lost control after a hit. */
  stun: number
  /** 0 closed … 1 open; the door eases towards doorTarget. */
  door: number
  doorTarget: number
  /** Held still (somebody is getting in or out, or a patrol has stopped). */
  hold: boolean
  siren: boolean
  /** Traffic route state. */
  path: Trip | null
  readonly ahead: Ahead
  /** Whoever drives it when it is not the player: temper, right foot and indicators. */
  readonly driver: Driver
  /** Seconds given way at a crossing; negative while it insists on going first. */
  waited: number
  /** Standing at, or braking for, a red light: it is not going to cross anybody. */
  atRed: boolean
  travelled: number
  lane: number
  cruise: number
  /** Patrol AI: seconds stuck, seconds reversing (traffic: waiting behind a stopped car, seconds overtaking), whether officers already got out. */
  stuck: number
  reversing: number
  deployed: boolean
  /** Scene group at the driver's hips, once mounted. */
  seat: Group | null
  /** The figures riding in it (driver first; a motorbike can carry a passenger), once mounted. */
  readonly riders: Human[]
  /** Motorbikes: on its side as a free body after a crash; `fall` asks for it, with the velocity it falls at. */
  down: boolean
  fall: { readonly vx: number; readonly vy: number; readonly vz: number; readonly spin: number } | null
  /** Motorbikes: somebody is standing it up again (0 lying … 1 upright). */
  lift: number
  /** Bicycles: angle of the cranks (rad; the left pedal is down at 0), and whether the rider is pedalling. */
  crank: number
  pedalling: boolean
  /** Two armed robbers on a motorbike (gang.ts). */
  gang: Gang | null
}

export interface Gang {
  passenger: boolean
  /** Seconds until they start something, shots left, until the next one, and since the last. */
  calm: number
  shots: number
  shootIn: number
  recoil: number
  /** Heading of the gun against the bike, and pitch. */
  aimYaw: number
  aimPitch: number
  fleeing: boolean
}

let nextId = 1

export const fleet = {
  live: new Map<number, LiveVehicle>(),
  /** The vehicle of a Rapier collider (by handle). */
  handles: new Map<number, LiveVehicle>(),
  /** The player's figure at the wheel, for whatever takes over from it when they are thrown out. */
  hero: null as Human | null,
  /** The streets around the player (VehicleFleet keeps it up to date). */
  streets: null as RoadGraph | null,
  /** The car the player is in, or last got out of (headlights, tyre effects, run-overs). */
  playerCarId: null as number | null,
}

interface FleetStore {
  readonly entries: readonly FleetEntry[]
  /** Resprayed vehicles. */
  readonly paints: Readonly<Record<number, string>>
  respray(id: number, paint: string): void
  add(e: Omit<FleetEntry, 'id'>): number
  remove(id: number): void
}

export const useFleet = create<FleetStore>((set) => ({
  entries: [],
  paints: {},
  respray(id, paint) {
    set((s) => ({ paints: { ...s.paints, [id]: paint } }))
  },
  add(e) {
    const id = nextId++
    set((s) => ({ entries: [...s.entries, { ...e, id }] }))
    return id
  },
  remove(id) {
    set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }))
  },
}))

const NPC_SHIRTS = ['#d9d4c7', '#3d5a80', '#8c2f39', '#2f4f3a', '#e0b84c', '#555b66', '#c96f3b', '#ffffff']
/** Bicycles keep this much closer to the kerb than cars (m). */
export const KERB = 1.1
export const COP_SHIRT = '#1b2848'

export function createLive(e: FleetEntry, roll = Math.random()): LiveVehicle {
  const spec = VEHICLES[e.kind]
  const path = e.route?.trip ?? null
  return {
    id: e.id,
    spec,
    role: e.role,
    occupant: e.role === 'traffic' ? 'npc' : e.role === 'police' ? 'cop' : 'none',
    driverShirt: e.role === 'police' ? COP_SHIRT : NPC_SHIRTS[Math.floor(roll * NPC_SHIRTS.length)]!,
    x: e.x,
    y: 0.05 + (e.y ?? 0),
    slope: 0,
    z: e.z,
    car: createCar(e.yaw),
    damage: newDamage(),
    condition: newCondition(!!spec.bike),
    flood: newFlood(),
    flight: newFlight(),
    shove: { x: 0, z: 0, spin: 0 },
    stun: 0,
    door: 0,
    doorTarget: 0,
    hold: false,
    siren: e.role === 'police' || !!e.block,
    path,
    ahead: newAhead(),
    driver: newDriver(e.id + roll),
    waited: 0,
    atRed: false,
    travelled: 0,
    lane: path ? laneOf(path.at.street.width) + (spec.bike ? KERB : 0) : 2,
    cruise: e.route?.speed ?? 9,
    stuck: 0,
    reversing: 0,
    deployed: false,
    seat: null,
    riders: [],
    down: false,
    fall: null,
    lift: 1,
    crank: 0.6,
    pedalling: e.role === 'traffic',
    gang: e.gang ? { passenger: true, calm: 1.5, shots: 0, shootIn: 0, recoil: 9, aimYaw: 0, aimPitch: 0, fleeing: false } : null,
  }
}

export function playerCar(): LiveVehicle | null {
  return fleet.playerCarId === null ? null : (fleet.live.get(fleet.playerCarId) ?? null)
}

/**
 * Getting in and out, step by step (car frame, driver's door on +x):
 * approach (walk round the car to the handle) → open → step (into the doorway) → pull (the driver is dragged out by
 * the arm and thrown on the street) → sit (on the edge of the seat) → swing (legs in) → close → driving;
 * leaving: exitOpen → swingOut → stand → leave → none. Motorbikes: approach → lift (if it is lying) → pull → mount →
 * driving, and dismount.
 */
export type BoardPhase =
  | 'none'
  | 'approach'
  | 'open'
  | 'step'
  | 'pull'
  | 'sit'
  | 'swing'
  | 'close'
  | 'lift'
  | 'mount'
  | 'driving'
  | 'exitOpen'
  | 'swingOut'
  | 'stand'
  | 'leave'
  | 'dismount'

interface Hold {
  readonly at: Vector3
  weight: number
}
const newHolds = (): Record<LimbName, Hold> => ({
  armL: { at: new Vector3(), weight: 0 },
  armR: { at: new Vector3(), weight: 0 },
  legL: { at: new Vector3(), weight: 0 },
  legR: { at: new Vector3(), weight: 0 },
})

/** Passes the hands and feet of a sequence on to a figure. */
export function applyHolds(human: Human, holds: Readonly<Record<LimbName, Hold>>): void {
  for (const name of ['armL', 'armR', 'legL', 'legR'] as const) if (holds[name].weight > 0) human.hold(name, holds[name].at, holds[name].weight)
}

export const boarding = {
  phase: 'none' as BoardPhase,
  t: 0,
  carId: null as number | null,
  /** Where the player's feet are and which way they face while the sequence moves them. */
  x: 0,
  y: 0,
  z: 0,
  facing: 0,
  /** Clip the avatar plays during the sequence (null: idle/walk by speed), and how far the back leans forward. */
  clip: null as string | null,
  clipRate: 1,
  restart: false,
  lean: 0,
  holds: newHolds(),
  /** Avatar visible on foot (false while seated: the car shows the seated figure). */
  onFoot: true,
  /** The driver being dragged out; StreetFights moves one of its figures along. */
  victim: { active: false, x: 0, y: 0, z: 0, yaw: 0, clip: 'Driving_Loop', rate: 1, holds: newHolds(), throw: null as { x: number; y: number; z: number } | null },
}

/** True while the sequence owns the player (no walking, punching or camera-relative input). */
export const boardingBusy = (): boolean => boarding.phase !== 'none' && boarding.phase !== 'driving'
