import { newDamage } from './damage'
import type { Group } from 'three'
import { create } from 'zustand'
import { createCar, type CarState } from './dynamics'
import { VEHICLES, type VehicleKind, type VehicleSpec } from './kinds'
import { buildPath, type Path } from './pathFollow'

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
  readonly z: number
  readonly yaw: number
  readonly role: Role
  /** Traffic: the street it drives along. */
  readonly route?: { readonly points: readonly number[]; readonly start: number; readonly lane: number; readonly speed: number }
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
  z: number
  readonly car: CarState
  readonly damage: ReturnType<typeof newDamage>
  /** 0 closed … 1 open; the door eases towards doorTarget. */
  door: number
  doorTarget: number
  /** Held still (somebody is getting in or out, or a patrol has stopped). */
  hold: boolean
  siren: boolean
  /** Traffic route state. */
  path: Path | null
  travelled: number
  lane: number
  /** Lane offset this frame (eases towards lane, or the other side while overtaking). */
  laneNow: number
  cruise: number
  /** Patrol AI: seconds stuck, seconds reversing (traffic: waiting behind a stopped car, seconds overtaking), whether officers already got out. */
  stuck: number
  reversing: number
  deployed: boolean
  /** Scene group at the driver's hips, once mounted. */
  seat: Group | null
}

let nextId = 1

export const fleet = {
  live: new Map<number, LiveVehicle>(),
  /** The car the player is in, or last got out of (headlights, tyre effects, run-overs). */
  playerCarId: null as number | null,
}

interface FleetStore {
  readonly entries: readonly FleetEntry[]
  add(e: Omit<FleetEntry, 'id'>): number
  remove(id: number): void
}

export const useFleet = create<FleetStore>((set) => ({
  entries: [],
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
export const COP_SHIRT = '#1b2848'

export function createLive(e: FleetEntry, roll = Math.random()): LiveVehicle {
  const spec = VEHICLES[e.kind]
  const path = e.route ? buildPath(e.route.points) : null
  return {
    id: e.id,
    spec,
    role: e.role,
    occupant: e.role === 'traffic' ? 'npc' : e.role === 'police' ? 'cop' : 'none',
    driverShirt: e.role === 'police' ? COP_SHIRT : NPC_SHIRTS[Math.floor(roll * NPC_SHIRTS.length)]!,
    x: e.x,
    y: 0.05,
    z: e.z,
    car: createCar(e.yaw),
    damage: newDamage(),
    door: 0,
    doorTarget: 0,
    hold: false,
    siren: e.role === 'police',
    path,
    travelled: e.route?.start ?? 0,
    lane: e.route?.lane ?? 2,
    laneNow: e.route?.lane ?? 2,
    cruise: e.route?.speed ?? 9,
    stuck: 0,
    reversing: 0,
    deployed: false,
    seat: null,
  }
}

export function playerCar(): LiveVehicle | null {
  return fleet.playerCarId === null ? null : (fleet.live.get(fleet.playerCarId) ?? null)
}

/**
 * Getting in and out, step by step (car frame, driver's door on +x):
 * approach (walk to the door) → open → pull (a driver is yanked out) → enter (sit in) → close → driving;
 * leaving: exitOpen → exit (climb out) → exitClose → none.
 */
export type BoardPhase = 'none' | 'approach' | 'open' | 'pull' | 'enter' | 'close' | 'driving' | 'exitOpen' | 'exit' | 'exitClose'

export const boarding = {
  phase: 'none' as BoardPhase,
  t: 0,
  carId: null as number | null,
  /** Where the player's feet are and which way they face while the sequence moves them. */
  x: 0,
  y: 0,
  z: 0,
  facing: 0,
  /** Clip the avatar plays during the sequence (null: idle/walk by speed). */
  clip: null as string | null,
  clipRate: 1,
  restart: false,
  /** Avatar visible on foot (false while seated: the car shows the seated figure). */
  onFoot: true,
}

/** True while the sequence owns the player (no walking, punching or camera-relative input). */
export const boardingBusy = (): boolean => boarding.phase !== 'none' && boarding.phase !== 'driving'
