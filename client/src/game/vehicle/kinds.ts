import carSpecs from './carSpecs.json'
import motoSpecs from './motoSpecs.json'
import { bikeSpecs, type BikeId } from './bikeSpecs'
import { boardingSpots } from './boardPath'
import { COMPACT_CAR, type CarConfig } from './dynamics'

/**
 * The vehicle types on the streets: cars common in Argentina at their real size (cars.glb, without badges or logos)
 * and the 4x4 of offroad.glb (closed in traffic, open for the player: "baqueano"). The taxi and the patrol car are
 * the Cronos and the Corolla in service livery.
 * Car frame: origin on the ground under the centre, nose towards +z, driver's side (Argentina drives on the right) +x.
 */
export type CarId = keyof typeof carSpecs
export type MotoId = keyof typeof motoSpecs
export type VehicleKind = CarId | MotoId | BikeId | 'jeep' | 'baqueano'

export interface DoorSpec {
  /** z of the front (hinge) edge, door length, and bottom/top heights. */
  readonly front: number
  readonly length: number
  readonly bottom: number
  readonly top: number
  /** x of the outer skin on the driver's side. */
  readonly side: number
}

export interface MotoSpec {
  readonly grip: readonly [number, number, number]
  readonly peg: readonly [number, number, number]
  /** Like `seat`, for the passenger. */
  readonly pillion: readonly [number, number, number]
  readonly pillionPeg: readonly [number, number, number]
  /** Steering head (y, z) and the rake of the fork (rad). */
  readonly head: readonly [number, number]
  readonly rake: number
}

export interface VehicleSpec {
  readonly kind: VehicleKind
  readonly label: string
  readonly body: 'car' | 'offroad' | 'moto'
  /** Motorbikes: grips and pegs (left side), the passenger's place, and the steering axis. */
  readonly moto?: MotoSpec
  /** Pedalled: no engine, no fuel, no radio. Length of the cranks, and how far the rider leans over the bars. */
  readonly bike?: { readonly crank: number; readonly stoop: number }
  /** No doors and no roof: getting in needs no door, and people show from outside. */
  readonly open?: boolean
  /** Rapier cuboid; its bottom sits 3 cm below the wheel soles. */
  readonly collider: { readonly halfExtents: readonly [number, number, number]; readonly centreY: number }
  readonly wheelRadius: number
  readonly axleFront: number
  readonly axleRear: number
  readonly track: number
  readonly config: CarConfig
  /** kg, for shoves and crashes between vehicles. */
  readonly mass: number
  readonly door: DoorSpec
  /** Root of the driver's figure when seated (car frame); the hips are HIPS_BACK behind it. */
  readonly seat: readonly [number, number, number]
  /** Height of the driver's ankles: under a low roof the figure sinks into the seat, the feet stay on the floor. */
  readonly feet: number
  /** Centre of the steering wheel. */
  readonly steering?: readonly [number, number, number]
  readonly paints: readonly string[]
  /** Headlamp height and front face z. */
  readonly lampY: number
  readonly nose: number
  /** Height and z of the middle of the roof (light bar, taxi sign). */
  readonly roof?: readonly [number, number]
}

/** White, silver and greys rule the streets; the rest is mostly black, red and blue. */
const PAINTS = ['#eceeee', '#eceeee', '#f4f4f1', '#b9bdc1', '#a9adb1', '#7d8287', '#565b61', '#33373c', '#121316', '#121316', '#9c1418', '#b3232a', '#1f3f73', '#16294a']

interface Drive {
  readonly maxSpeed?: number
  readonly accel?: number
  readonly brake?: number
  readonly lateralGrip?: number
  readonly rear?: number
  readonly tall?: number
  readonly spring?: number
  readonly damper?: number
}
const PICKUP: Drive = { maxSpeed: 31, accel: 8, brake: 13, lateralGrip: 12.8, rear: 0.8, tall: 0.27, spring: 1.35, damper: 0.27 }
const SUV: Drive = { maxSpeed: 32, accel: 7.8, brake: 13.5, lateralGrip: 13.4, rear: 0.2, tall: 0.26, spring: 1.4, damper: 0.29 }

/** Kerb weight plus a driver. Anything not listed is a small car. */
const MASS: Partial<Record<VehicleKind, number>> = { bora: 1390, a3: 1380, corolla: 1420, cronos: 1210, prisma: 1160, bj30: 1650, commander: 1850, amarok: 2180, hilux: 2130, ranger: 2250, kangoo: 1420, ecosport: 1380, taxi: 1240, police: 1560, jeep: 1880, baqueano: 1720, moto110: 175, moto150: 215, bici: 88, playera: 92, publica: 96 }
const massOf = (kind: VehicleKind): number => MASS[kind] ?? 1130

/** Top of the head and ankles above the root of a seated figure. */
const HEAD_TOP = 1.3
const ANKLE = 0.09

/** Sizes, axles, seats and doors come with the model: carSpecs.json is written by tools/assets/cars.py. */
function car(kind: CarId, drive: Drive = {}, paints: readonly string[] = PAINTS): VehicleSpec {
  const c = carSpecs[kind]
  const [w, h, l] = c.size as [number, number, number]
  const [sx, sy, sz] = c.seat as [number, number, number]
  return {
    kind,
    label: c.label,
    body: 'car',
    // The mirrors stay outside, and the roof edge is lower than the crown.
    collider: { halfExtents: [w, h - 0.05, l], centreY: h - 0.08 },
    wheelRadius: c.wheelRadius,
    axleFront: c.axleFront,
    axleRear: c.axleRear,
    track: c.track,
    config: { ...COMPACT_CAR, wheelBase: c.wheelBase, wheelRadius: c.wheelRadius, ...drive },
    mass: massOf(kind),
    door: c.door,
    seat: [sx, Math.min(sy, c.headroom - HEAD_TOP), sz],
    feet: sy + ANKLE,
    steering: c.steering as [number, number, number],
    paints,
    lampY: c.lampY,
    nose: l,
    roof: [c.roof, c.roofZ],
  }
}

const offroad = (kind: VehicleKind, open: boolean, paints: readonly string[]): VehicleSpec => ({
  kind,
  label: '4x4',
  body: 'offroad',
  open,
  collider: { halfExtents: [0.95, 0.88, 2.24], centreY: 0.85 },
  wheelRadius: 0.44,
  axleFront: 1.47,
  axleRear: -1.47,
  track: 0.79,
  config: { ...COMPACT_CAR, maxSpeed: 30, accel: 8.6, brake: 13.5, lateralGrip: 13.4, rear: 0.62, tall: 0.27, spring: 1.25, damper: 0.24, wheelBase: 2.94, wheelRadius: 0.44 },
  mass: massOf(kind),
  door: { front: 0.56, length: 0.9, bottom: 0.79, top: 1.8, side: 0.8 },
  seat: [0.38, 0.5, -0.1],
  feet: 0.5 + ANKLE,
  steering: [0.38, 1.2, 0.15],
  paints,
  lampY: 0.97,
  nose: 2.24,
})

/** Motorbikes (tools/assets/moto.py): quick off the line, nimble and grippy, and they lean. */
function moto(kind: MotoId, drive: Drive, paints: readonly string[]): VehicleSpec {
  const c = motoSpecs[kind]
  type P3 = [number, number, number]
  return {
    kind,
    label: c.label,
    body: 'moto',
    moto: { grip: c.grip as P3, peg: c.peg as P3, pillion: c.pillion as P3, pillionPeg: c.pillionPeg as P3, head: c.head as [number, number], rake: c.rake },
    collider: { halfExtents: [0.3, 0.52, c.length / 2], centreY: 0.49 },
    wheelRadius: c.wheelRadius,
    axleFront: c.axleFront,
    axleRear: c.axleRear,
    track: 0,
    config: { ...COMPACT_CAR, maxReverse: 2, brake: 13, rolling: 1, maxSteer: 0.62, steerRate: 7, lateralGrip: 26, wheelBase: c.axleFront - c.axleRear, wheelRadius: c.wheelRadius, leans: true, ...drive },
    mass: massOf(kind),
    door: { front: 0.4, length: 0.8, bottom: 0.1, top: 1, side: 0.3 },
    seat: c.seat as P3,
    feet: c.peg[1]! + ANKLE,
    paints,
    lampY: c.lampY,
    nose: c.length / 2,
  }
}

/** Pace of an easy ride and of pedalling hard (m/s). */
export const EASY_PEDAL = 6.4
export const HARD_PEDAL = 11.2

/** Bicycles (bikes.ts): motorbikes with legs for an engine. */
function bike(kind: BikeId, paints: readonly string[]): VehicleSpec {
  const c = bikeSpecs[kind]
  return {
    kind,
    label: c.label,
    body: 'moto',
    bike: { crank: c.crank, stoop: c.stoop },
    moto: { grip: c.grip, peg: c.peg, pillion: c.seat, pillionPeg: c.peg, head: c.head, rake: c.rake },
    collider: { halfExtents: [0.26, 0.5, c.length / 2], centreY: 0.47 },
    wheelRadius: c.wheelRadius,
    axleFront: c.axleFront,
    axleRear: c.axleRear,
    track: 0,
    config: { ...COMPACT_CAR, maxSpeed: 14, maxReverse: 1.2, accel: 3.4, brake: 7, rolling: 0.35, drag: 0.05, maxSteer: 0.68, lateralGrip: 17, wheelBase: c.axleFront - c.axleRear, wheelRadius: c.wheelRadius, leans: true },
    mass: massOf(kind),
    door: { front: 0.4, length: 0.8, bottom: 0.1, top: 1, side: 0.24 },
    seat: c.seat,
    feet: c.peg[1] + ANKLE,
    paints,
    lampY: c.lampY,
    nose: c.length / 2,
  }
}

export const VEHICLES: Readonly<Record<VehicleKind, VehicleSpec>> = {
  c3: car('c3'),
  '208': car('208', { maxSpeed: 33, accel: 8.2 }, ['#eceeee', '#f4f4f1', '#a9adb1', '#565b61', '#121316', '#b3232a', '#1d4f9c', '#d98e1f']),
  bora: car('bora', { maxSpeed: 35, accel: 8.8, lateralGrip: 15 }, ['#b9bdc1', '#a9adb1', '#121316', '#33373c', '#1c2c44', '#5b1f24', '#eceeee', '#2c4a3f']),
  gol: car('gol', { maxSpeed: 30, accel: 7.6, lateralGrip: 14 }),
  polo: car('polo'),
  fox: car('fox', { maxSpeed: 30, accel: 7.6, tall: 0.22 }),
  a3: car('a3', { maxSpeed: 38, accel: 10.2, brake: 16, lateralGrip: 16.5, rear: 0.35, tall: 0.17, spring: 1.9, damper: 0.42 }, ['#f4f4f1', '#121316', '#33373c', '#a9adb1', '#9c1418', '#16294a']),
  bj30: car('bj30', SUV, ['#eceeee', '#8a9199', '#121316', '#4f5a4a', '#a38f6d']),
  commander: car('commander', SUV, ['#f4f4f1', '#121316', '#4a4f55', '#8f9499', '#2a3a4f', '#5b2a26']),
  prisma: car('prisma', { accel: 7.8 }),
  cronos: car('cronos', { accel: 7.8 }),
  etios: car('etios', { maxSpeed: 30, accel: 7.7 }),
  corolla: car('corolla', { maxSpeed: 34, accel: 8.6, lateralGrip: 14.8 }),
  amarok: car('amarok', { ...PICKUP, maxSpeed: 35, accel: 9.4, brake: 14, lateralGrip: 13.6 }, ['#f4f4f1', '#eceeee', '#121316', '#4a4f55', '#a9adb1', '#1f3a5c', '#8f1a1d']),
  hilux: car('hilux', PICKUP, ['#f4f4f1', '#eceeee', '#b9bdc1', '#4a4f55', '#121316', '#9c1418']),
  ranger: car('ranger', PICKUP, ['#eceeee', '#4a4f55', '#121316', '#b9bdc1', '#1f4a86', '#a5521f']),
  sandero: car('sandero', { maxSpeed: 30, accel: 7.6 }),
  kangoo: car('kangoo', { maxSpeed: 28, accel: 6.8, lateralGrip: 12.8, tall: 0.26, spring: 1.4, damper: 0.28 }, ['#f4f4f1', '#eceeee', '#eceeee', '#b9bdc1', '#7d8287', '#9c1418']),
  ecosport: car('ecosport', SUV),
  taxi: car('taxi', { accel: 7.8 }, ['#111214']),
  police: car('police', { maxSpeed: 37, accel: 10, brake: 16, lateralGrip: 16.2, rear: 0.4, spring: 1.8, damper: 0.4 }, ['#eef0f2']),
  jeep: offroad('jeep', false, ['#55613f', '#2d3a2a', '#8c7a55', '#a63a2b', '#e2ddd0', '#353e4a', '#998470', '#e2a641', '#536678', '#353836']),
  moto110: moto('moto110', { maxSpeed: 25, accel: 8.6 }, ['#1d4f9c', '#b3232a', '#121316', '#eceeee', '#7d8287', '#1f6b4a']),
  moto150: moto('moto150', { maxSpeed: 32, accel: 10.5 }, ['#b3232a', '#121316', '#1f3f73', '#33373c', '#d98e1f']),
  bici: bike('bici', ['#1f3f73', '#121316', '#b3232a', '#2f6b3a', '#d98e1f', '#5b2a6b']),
  playera: bike('playera', ['#7fb7b0', '#b3232a', '#e8ded0', '#1f3f73', '#d86a8a', '#121316']),
  publica: bike('publica', ['#ff9433']),
  baqueano: offroad('baqueano', true, ['#a80f12']),
}

/** Traffic mix: relative weights, roughly how often each one goes by in Rosario. */
export const TRAFFIC: readonly (readonly [VehicleKind, number])[] = [
  ['taxi', 14],
  ['gol', 10],
  ['cronos', 9],
  ['208', 7],
  ['etios', 6],
  ['corolla', 6],
  ['hilux', 6],
  ['prisma', 6],
  ['sandero', 5],
  ['c3', 5],
  ['polo', 5],
  ['fox', 5],
  ['bora', 5],
  ['kangoo', 5],
  ['ecosport', 4],
  ['amarok', 4],
  ['ranger', 3],
  ['commander', 2],
  ['a3', 2],
  ['bj30', 2],
  ['jeep', 1],
  ['moto110', 13],
  ['moto150', 7],
  ['bici', 4],
  ['playera', 3],
]
const TOTAL = TRAFFIC.reduce((sum, [, weight]) => sum + weight, 0)

export function pickTrafficKind(roll: number): VehicleKind {
  let acc = 0
  for (const [kind, weight] of TRAFFIC) {
    acc += weight / TOTAL
    if (roll < acc) return kind
  }
  return 'gol'
}

export function pickPaint(spec: VehicleSpec, roll: number): string {
  return spec.paints[Math.min(spec.paints.length - 1, Math.floor(roll * spec.paints.length))]!
}

/** Where to stand to open the driver's door or to get on a motorbike (car frame). */
export function doorStand(spec: VehicleSpec): readonly [number, number] {
  return boardingSpots(spec).handle
}

/** Car-frame point to world (yaw about +y; forward = (sin yaw, cos yaw), +x = (cos yaw, −sin yaw)). */
export function toWorld(x: number, z: number, car: { x: number; z: number; yaw: number }): [number, number] {
  const s = Math.sin(car.yaw)
  const c = Math.cos(car.yaw)
  return [car.x + x * c + z * s, car.z - x * s + z * c]
}
