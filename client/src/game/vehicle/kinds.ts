import { COMPACT_CAR, type CarConfig } from './dynamics'

/**
 * The vehicle types on the streets. All fictional and unbranded: the hatchback is the "Litoral" from street.glb, the
 * 4x4 and the pickup are built procedurally (bodies.ts); taxi and patrol car are Litorals with roof gear.
 * Car frame: origin on the ground under the centre, nose towards +z, driver's side (Argentina drives on the right) +x.
 */
export type VehicleKind = 'litoral' | 'jeep' | 'pickup' | 'taxi' | 'police'

export interface DoorSpec {
  /** z of the front (hinge) edge, door length, and bottom/top heights. */
  readonly front: number
  readonly length: number
  readonly bottom: number
  readonly top: number
  /** x of the outer skin on the driver's side. */
  readonly side: number
}

export interface VehicleSpec {
  readonly kind: VehicleKind
  readonly label: string
  readonly body: 'litoral' | 'jeep' | 'pickup'
  /** Rapier cuboid; its bottom sits 3 cm below the wheel soles. */
  readonly collider: { readonly halfExtents: readonly [number, number, number]; readonly centreY: number }
  readonly wheelRadius: number
  readonly axleFront: number
  readonly axleRear: number
  readonly track: number
  readonly config: CarConfig
  readonly door: DoorSpec
  /** Driver's hips when seated (car frame). */
  readonly seat: readonly [number, number, number]
  readonly paints: readonly string[]
  /** Headlamp height and front face z. */
  readonly lampY: number
  readonly nose: number
}

const LITORAL_DOOR: DoorSpec = { front: 0.95, length: 1.15, bottom: 0.32, top: 1.38, side: 0.93 }
const litoral = (kind: VehicleKind, label: string, paints: readonly string[], config: CarConfig = COMPACT_CAR): VehicleSpec => ({
  kind,
  label,
  body: 'litoral',
  collider: { halfExtents: [0.9, 0.6, 2.1], centreY: 0.57 },
  wheelRadius: 0.32,
  axleFront: 1.35,
  axleRear: -1.3,
  track: 0.88,
  config,
  door: LITORAL_DOOR,
  seat: [0.38, 0.17, 0.05],
  paints,
  lampY: 0.6,
  nose: 2.12,
})

export const VEHICLES: Readonly<Record<VehicleKind, VehicleSpec>> = {
  litoral: litoral('litoral', 'Litoral', ['#2b5d8a', '#8a2b2b', '#c9a227', '#3f6b45', '#d8d4c8', '#4a4a52', '#6b3f7a', '#e5e7ea', '#16191c', '#235651', '#9eacb3', '#be5530', '#93aab4', '#f1eee3', '#28364c', '#753746']),
  taxi: litoral('taxi', 'Taxi', ['#111214']),
  police: litoral('police', 'Patrullero', ['#eef0f2'], { ...COMPACT_CAR, maxSpeed: 30, accel: 10, lateralGrip: 34 }),
  jeep: {
    kind: 'jeep',
    label: '4x4',
    body: 'jeep',
    collider: { halfExtents: [0.95, 0.85, 2.02], centreY: 0.82 },
    wheelRadius: 0.42,
    axleFront: 1.25,
    axleRear: -1.25,
    track: 0.86,
    config: { ...COMPACT_CAR, maxSpeed: 24, accel: 7.6, brake: 15, lateralGrip: 27, wheelBase: 2.5, wheelRadius: 0.42 },
    door: { front: 0.62, length: 1.05, bottom: 0.5, top: 1.88, side: 0.96 },
    seat: [0.4, 0.6, -0.35],
    paints: ['#55613f', '#2d3a2a', '#8c7a55', '#a63a2b', '#e2ddd0', '#353e4a', '#998470', '#e2a641', '#536678', '#353836'],
    lampY: 0.95,
    nose: 2.05,
  },
  pickup: {
    kind: 'pickup',
    label: 'Camioneta',
    body: 'pickup',
    collider: { halfExtents: [0.95, 0.75, 2.6], centreY: 0.72 },
    wheelRadius: 0.38,
    axleFront: 1.65,
    axleRear: -1.55,
    track: 0.86,
    config: { ...COMPACT_CAR, maxSpeed: 25, accel: 7, brake: 14, lateralGrip: 26, wheelBase: 3.2, wheelRadius: 0.38 },
    door: { front: 0.72, length: 1.15, bottom: 0.45, top: 1.74, side: 0.96 },
    seat: [0.4, 0.46, -0.05],
    paints: ['#b9bcc0', '#1f3c63', '#7a1f1f', '#e8e6e0', '#2b2b2b', '#b3a897', '#395b62', '#212f3a', '#8d9379', '#e3e7ed'],
    lampY: 0.88,
    nose: 2.6,
  },
}

/** Traffic mix: mostly hatchbacks, some pickups, 4x4s and taxis. */
const TRAFFIC: readonly [VehicleKind, number][] = [
  ['litoral', 0.5],
  ['taxi', 0.18],
  ['pickup', 0.18],
  ['jeep', 0.14],
]

export function pickTrafficKind(roll: number): VehicleKind {
  let acc = 0
  for (const [kind, weight] of TRAFFIC) {
    acc += weight
    if (roll < acc) return kind
  }
  return 'litoral'
}

export function pickPaint(spec: VehicleSpec, roll: number): string {
  return spec.paints[Math.min(spec.paints.length - 1, Math.floor(roll * spec.paints.length))]!
}

/** Where to stand to open the driver's door (car frame): beside the door, just behind its rear edge. */
export function doorStand(spec: VehicleSpec): [number, number] {
  return [spec.door.side + 0.55, spec.door.front - spec.door.length * 0.75]
}

/** Car-frame point to world (yaw about +y; forward = (sin yaw, cos yaw), +x = (cos yaw, −sin yaw)). */
export function toWorld(x: number, z: number, car: { x: number; z: number; yaw: number }): [number, number] {
  const s = Math.sin(car.yaw)
  const c = Math.cos(car.yaw)
  return [car.x + x * c + z * s, car.z - x * s + z * c]
}
