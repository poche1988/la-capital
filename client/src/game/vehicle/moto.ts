import type RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3, type Group } from 'three'
import { combat } from '../combat/combat'
import type { Human } from '../player/humans'
import { sfx } from '../audio/sfx'
import { forceOut } from './boardingLogic'
import type { LiveVehicle } from './fleet'
import type { VehicleSpec } from './kinds'
import { travelYaw } from './dynamics'

/** Closing speed (m/s) at which hitting something solid throws the riders off, and at which being hit does. */
export const CRASH_SPEED = 6
export const KNOCK_SPEED = 2.2

/** Harm from coming off a motorbike at `speed` (m/s): scrapes in town, serious from ~60 km/h. */
export function fallDamage(speed: number): number {
  return Math.min(80, Math.max(0, Math.abs(speed) - 3) * 2.6)
}

/** The bike's velocity over the ground. */
export function velocityOf(v: LiveVehicle): { x: number; z: number } {
  const yaw = travelYaw(v.car)
  return { x: Math.sin(yaw) * v.car.speed, z: Math.cos(yaw) * v.car.speed }
}

interface Launch {
  readonly x: number
  readonly z: number
  /** Extra harm for the driver (a bullet) and whether the player is to blame. */
  readonly harm?: number
  readonly byPlayer?: boolean
}

/** One rider comes off with the speed they were carrying; the figure on the street takes over from the one on the bike. */
export function throwRider(v: LiveVehicle, seat: number, { x, z, harm = 0, byPlayer = false }: Launch): void {
  const speed = Math.hypot(x, z)
  const vy = 0.9 + Math.min(2.6, speed * 0.16)
  if (v.occupant === 'player') {
    combat.player.fall = { vx: x, vy, vz: z, from: v.riders[0] ?? null, harm: harm + fallDamage(speed) * 0.7, stand: null }
    return
  }
  combat.spawns.push({
    x: v.x,
    z: v.z,
    yaw: v.car.yaw,
    shirt: v.driverShirt,
    cop: false,
    start: 'thrown',
    vx: x + (Math.random() - 0.5) * 0.8,
    vy,
    vz: z + (Math.random() - 0.5) * 0.8,
    from: v.riders[seat],
    chorro: v.gang ? seat : undefined,
    harm: harm + fallDamage(speed),
    byPlayer,
  })
}

/**
 * The motorbike goes down: everybody on it comes off with `launch`, and the bike itself carries on at `bike` as a free
 * body (Vehicle.tsx picks up `fall`).
 */
export function spill(v: LiveVehicle, launch: Launch, bike: { x: number; z: number }, spin = 0): void {
  if (v.down || v.fall) return
  v.fall = { vx: bike.x, vy: 0.4 + Math.min(1.4, Math.hypot(bike.x, bike.z) * 0.07), vz: bike.z, spin }
  if (v.occupant === 'none') return
  throwRider(v, 0, launch)
  if (v.gang?.passenger) throwRider(v, 1, { ...launch, harm: 0 })
  if (v.occupant === 'player') forceOut(true)
  v.occupant = 'none'
  v.role = 'parked'
  v.gang = null
  v.car.speed = 0
  sfx.carHit(6 + Math.hypot(bike.x, bike.z) * 0.4)
}

const DENSITY = 420
/** Same constant pull as the ragdolls: the physics world has no gravity of its own. */
const GRAVITY = 15
/** Shares the ragdolls' group, so riders and bike do not push each other apart while they separate. */
const GROUPS = (0x0002 << 16) | (0xffff & ~0x0002)
const q = new Quaternion()
const axis = new Vector3()

export interface Wreck {
  /** Heading and roll of the bike as it lies. */
  pose(): { yaw: number; roll: number }
  end(): void
}

/** Turns the bike's body into a free one shaped like the bike: frame, handlebars and two wheels. */
export function startWreck(world: RAPIER.World, rapier: typeof RAPIER, body: RAPIER.RigidBody, main: RAPIER.Collider, v: LiveVehicle): Wreck {
  const { spec, car, fall } = v
  const m = spec.moto!
  const r = spec.wheelRadius
  // Rapier keeps colliding with a collider that was switched off, so the box of the standing bike is folded away instead.
  const groups = main.collisionGroups()
  main.setCollisionGroups(0)
  main.setHalfExtents({ x: 0.01, y: 0.01, z: 0.01 })
  body.setBodyType(rapier.RigidBodyType.Dynamic, true)
  // The lean of the model becomes a real rotation of the body.
  q.setFromAxisAngle(axis.set(0, 1, 0), car.yaw).multiply(new Quaternion().setFromAxisAngle(axis.set(0, 0, 1), car.roll))
  body.setRotation(q, true)
  const across = new Quaternion().setFromAxisAngle(axis.set(0, 0, 1), Math.PI / 2)
  const shapes = [
    rapier.ColliderDesc.cuboid(0.1, 0.24, 0.42).setTranslation(0, 0.52, -0.08),
    rapier.ColliderDesc.capsule(m.grip[0] - 0.03, 0.035).setTranslation(0, m.grip[1], m.grip[2]).setRotation(across),
    rapier.ColliderDesc.capsule(m.peg[0], 0.03).setTranslation(0, m.peg[1], m.peg[2]).setRotation(across),
    ...[spec.axleFront, spec.axleRear].map((z) => rapier.ColliderDesc.cylinder(0.035, r).setTranslation(0, r, z).setRotation(across)),
  ]
  const colliders = shapes.map((s) => world.createCollider(s.setDensity(DENSITY).setFriction(0.62).setRestitution(0.12).setCollisionGroups(GROUPS), body))
  body.setLinearDamping(0.15)
  body.setAngularDamping(0.9)
  body.enableCcd(true)
  body.recomputeMassPropertiesFromColliders()
  body.resetForces(true)
  body.addForce({ x: 0, y: -GRAVITY * body.mass(), z: 0 }, true)
  const f = fall ?? { vx: 0, vy: 0, vz: 0, spin: 0 }
  // Falls to the side it was leaning to, or to either.
  const side = Math.abs(car.roll) > 0.05 ? Math.sign(car.roll) : Math.random() < 0.5 ? 1 : -1
  const roll = side * (1.8 + Math.min(3.5, Math.hypot(f.vx, f.vz) * 0.2))
  // It tips over about its tyres, so the middle moves sideways too: spinning on the spot, the ground would set it upright.
  const aside = -roll * body.localCom().y
  body.setLinvel({ x: f.vx + Math.cos(car.yaw) * aside, y: f.vy, z: f.vz - Math.sin(car.yaw) * aside }, true)
  body.setAngvel({ x: Math.sin(car.yaw) * roll, y: f.spin, z: Math.cos(car.yaw) * roll }, true)
  return {
    pose() {
      const t = body.rotation()
      q.set(t.x, t.y, t.z, t.w)
      const ahead = axis.set(0, 0, 1).applyQuaternion(q)
      const yaw = Math.hypot(ahead.x, ahead.z) > 0.05 ? Math.atan2(ahead.x, ahead.z) : car.yaw
      const left = axis.set(1, 0, 0).applyQuaternion(q).y
      const up = axis.set(0, 1, 0).applyQuaternion(q).y
      return { yaw, roll: Math.atan2(left, up) }
    },
    end() {
      for (const c of colliders) world.removeCollider(c, false)
      body.resetForces(false)
      body.setLinvel({ x: 0, y: 0, z: 0 }, false)
      body.setAngvel({ x: 0, y: 0, z: 0 }, false)
      body.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true)
      const [x, y, z] = spec.collider.halfExtents
      main.setHalfExtents({ x, y, z })
      main.setCollisionGroups(groups)
    },
  }
}

const hands = [new Vector3(), new Vector3()] as const
const feet = [new Vector3(), new Vector3()] as const

/** Grip (side ±1) in the bike frame, turned with the handlebars. */
export function gripAt(spec: VehicleSpec, side: number, steer: number, out: Vector3): Vector3 {
  const m = spec.moto!
  const [hy, hz] = m.head
  axis.set(0, Math.cos(m.rake), -Math.sin(m.rake))
  return out.set(side * m.grip[0], m.grip[1] - hy, m.grip[2] - hz).applyAxisAngle(axis, steer).add(axis.set(0, hy, hz))
}

/** Poses a figure on the bike: hands on the grips and feet on the pegs, whatever the bars and the lean do. */
export function rideAsDriver(h: Human, v: LiveVehicle, frame: Group, dt: number): void {
  const m = v.spec.moto!
  const { bike } = v.spec
  frame.updateWorldMatrix(true, false)
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    gripAt(v.spec, side, v.car.steer, hands[i]).applyMatrix4(frame.matrixWorld)
    // Stopped, the left foot goes down.
    const stand = side === 1 && Math.abs(v.car.speed) < 0.6
    feet[i].set(side * (m.peg[0] + (stand ? 0.14 : 0)), stand ? 0.1 : m.peg[1] + 0.09, m.peg[2])
    // On a bicycle they go round with the pedals.
    if (bike && !stand) feet[i].set(side * m.peg[0], m.peg[1] + 0.09 - side * Math.cos(v.crank) * bike.crank, m.peg[2] - 0.05 - side * Math.sin(v.crank) * bike.crank)
    feet[i].applyMatrix4(frame.matrixWorld)
    h.hold(i === 0 ? 'armL' : 'armR', hands[i])
    h.hold(i === 0 ? 'legL' : 'legR', feet[i])
  }
  h.aim(0, (bike ? bike.stoop : 0.16) + Math.min(0.2, Math.abs(v.car.speed) * 0.009))
  h.animate('Driving_Loop', dt)
}

/** The one behind: a hand on the driver, the other one holding the gun. */
export function rideAsPassenger(h: Human, v: LiveVehicle, frame: Group, dt: number): void {
  const m = v.spec.moto!
  const g = v.gang
  frame.updateWorldMatrix(true, false)
  for (const [i, side] of [[0, 1], [1, -1]] as const) {
    feet[i].set(side * m.pillionPeg[0], m.pillionPeg[1] + 0.09, m.pillionPeg[2]).applyMatrix4(frame.matrixWorld)
    h.hold(i === 0 ? 'legL' : 'legR', feet[i])
  }
  hands[0].set(0.17, v.spec.seat[1] + 0.62, v.spec.seat[2] - 0.22).applyMatrix4(frame.matrixWorld)
  h.hold('armL', hands[0], 0.95)
  const aiming = !!g && g.shots > 0
  if (g) {
    h.aim(g.aimYaw, g.aimPitch)
    h.wield(true)
  }
  const fired = !!g && g.recoil === 0
  h.animate('Driving_Loop', dt, 1, false, g && g.recoil < 0.32 ? { name: 'Pistol_Shoot', rate: 1.6, restart: fired } : { name: aiming ? 'Pistol_Aim_Neutral' : 'Pistol_Idle_Loop' })
}
