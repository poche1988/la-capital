import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { cameraRig, input, readAxes } from '../input/input'
import { createPlayerController } from '../player/characterController'
import { playerRig } from '../player/rig'
import { weather } from '../weather/weather'
import { combat } from '../combat/combat'
import { sfx } from '../audio/sfx'
import { applyCar, useCarParts } from './carParts'
import { forward, stepCar, travelYaw } from './dynamics'
import { boarding, createLive, fleet, type FleetEntry, type LiveVehicle } from './fleet'
import { laneOffset, pingPong, sampleAt } from './pathFollow'
import { drive } from './vehicleStore'
import { VehicleModel } from './VehicleModel'

const GRAVITY = 26
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
/** Rear wheel contact points in the car frame, for skid marks and smoke. */
const REAR_X = 0.74

/** Distance ahead of the car's centre to (x, z) if it is in the car's lane, else Infinity. */
function aheadInLane(v: LiveVehicle, yaw: number, x: number, z: number, halfWidth: number): number {
  const dx = x - v.x
  const dz = z - v.z
  const along = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  return along > 0 && Math.abs(side) < halfWidth ? along : Infinity
}

/** Seconds a traffic car waits behind a stopped car before overtaking it on the other side of the street. */
const PASS_AFTER = 3
const PASS_TIME = 5

/**
 * One vehicle. The role decides who drives it this frame: the player (keys, through the shared dynamics), a traffic
 * driver (follows its street, brakes for people and cars ahead), a patrol (chases the player, police/patrol.ts),
 * or nobody (it rolls to a stop). All roles move a kinematic body; the player's car and patrols
 * collide through Rapier's character controller.
 */
export function Vehicle({ entry, patrol }: { entry: FleetEntry; patrol: (v: LiveVehicle, dt: number) => { throttle: number; steer: number; handbrake?: boolean } }) {
  const bodyRef = useRef<RapierRigidBody>(null)
  const colliderRef = useRef<RapierCollider>(null)
  const parts = useCarParts()
  const { world, rapier } = useRapier()
  const live = useMemo(() => createLive(entry), [entry])
  const controller = useRef<ReturnType<typeof createPlayerController<ReturnType<typeof world.createCharacterController>>> | null>(null)
  const vy = useRef(0)
  const spec = live.spec

  useEffect(() => {
    fleet.live.set(live.id, live)
    const c = createPlayerController(world)
    controller.current = c
    return () => {
      fleet.live.delete(live.id)
      world.removeCharacterController(c)
      controller.current = null
    }
  }, [world, live])

  useFrame((_, delta) => {
    const body = bodyRef.current
    const collider = colliderRef.current
    const cc = controller.current
    if (!body || !collider || !cc) return
    const dt = Math.min(delta, 0.05)
    const s = live.car
    live.door += (live.doorTarget - live.door) * (1 - Math.exp(-9 * dt))

    // ---- Traffic: follow the street, unless something is in the way or somebody is getting in ----
    if (live.role === 'traffic' && live.path && live.occupant === 'npc') {
      const p = live.path
      const { distance, forward: ahead } = pingPong(live.travelled, p.length)
      const raw = sampleAt(p, distance)
      const along = ahead ? raw : { ...raw, yaw: raw.yaw + Math.PI }
      // Gap to whatever is ahead in the lane, bumper to bumper: the player, or another vehicle.
      const myHalf = spec.collider.halfExtents[2]
      let gap = aheadInLane(live, s.yaw, playerRig.position.x, playerRig.position.z, 1.6) - myHalf - 0.5
      let stoppedAhead = false
      for (const o of fleet.live.values()) {
        if (o === live) continue
        const g = aheadInLane(live, s.yaw, o.x, o.z, 1.9) - myHalf - o.spec.collider.halfExtents[2]
        if (g < gap) [gap, stoppedAhead] = [g, Math.abs(o.car.speed) < 0.5 && o.role !== 'traffic']
      }
      // Ease to a stop about two metres behind; overtake a car that is parked or abandoned in the lane.
      live.stuck = gap < 6 && stoppedAhead ? live.stuck + dt : 0
      if (live.stuck > PASS_AFTER) {
        live.reversing = PASS_TIME
        live.stuck = 0
      }
      const passing = live.reversing > 0
      if (passing) live.reversing -= dt
      if (passing) gap = Infinity
      const target = live.hold ? 0 : Math.max(0, Math.min(live.cruise, (gap - 2) * 1.3))
      if (target < 1 && s.speed > 4 && Math.random() < dt * 0.8) sfx.horn(Math.hypot(live.x - playerRig.position.x, live.z - playerRig.position.z))
      s.speed += Math.sign(target - s.speed) * Math.min(Math.abs(target - s.speed), (target < s.speed ? 16 : 4) * dt)
      live.travelled += s.speed * dt
      // Overtaking: swing out across the centre line.
      live.laneNow += ((passing ? -live.lane * 0.8 : live.lane) - live.laneNow) * (1 - Math.exp(-1.5 * dt))
      const pos = laneOffset(along, live.laneNow)
      s.yaw += wrap(along.yaw - s.yaw) * (1 - Math.exp(-6 * dt))
      s.wheelSpin += (s.speed * dt) / spec.wheelRadius
      live.x = pos.x
      live.z = pos.z
      live.y = 0.05
      body.setNextKinematicTranslation({ x: pos.x, y: live.y, z: pos.z })
    } else {
      // ---- Driven (player or patrol) or nobody: dynamics + collisions ----
      const driving = live.role === 'player' && boarding.phase === 'driving' && boarding.carId === live.id
      const grip = 1 - 0.4 * weather.wet
      let controls: { throttle: number; steer: number; handbrake?: boolean; grip: number } = { throttle: 0, steer: 0, grip }
      if (driving) {
        const axes = readAxes(input.keys)
        controls = { throttle: axes.z, steer: -axes.x, handbrake: input.keys.has('Space'), grip }
      } else if (live.role === 'police' && live.occupant === 'cop' && !live.hold) controls = { ...patrol(live, dt), grip }
      if (!driving && controls.throttle === 0) {
        // Nobody at the wheel (or holding still): brake to a stop.
        const k = live.hold ? 6 : Math.abs(s.speed) < 3 ? 4 : 0.8
        s.speed *= Math.exp(-k * dt)
      }
      stepCar(s, controls, spec.config, dt)
      if (driving) {
        s.speed *= drive.bump
        drive.bump = 1
      }
      const p = body.translation()
      const [fx, fz] = forward(travelYaw(s))
      const desired = { x: fx * s.speed * dt, y: vy.current * dt, z: fz * s.speed * dt }
      vy.current -= GRAVITY * dt
      cc.computeColliderMovement(collider, desired, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC)
      const move = cc.computedMovement()
      const planned = Math.hypot(desired.x, desired.z)
      if (planned > 1e-4) {
        const ratio = Math.min(1, Math.hypot(move.x, move.z) / planned)
        if (ratio < 0.85) {
          if (Math.abs(s.speed) > 8 && (driving || live.role === 'police')) {
            sfx.carHit(s.speed * 0.6)
            if (driving) combat.shake = Math.max(combat.shake, 0.2)
          }
          s.speed *= 0.35 + 0.65 * ratio // hit something: lose speed
          s.slip *= 0.5
        }
      }
      if (cc.computedGrounded() && vy.current < 0) vy.current = 0
      live.x = p.x + move.x
      live.y = p.y + move.y
      live.z = p.z + move.z
      body.setNextKinematicTranslation({ x: live.x, y: live.y, z: live.z })
    }
    const h = s.yaw / 2
    body.setNextKinematicRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) })
    applyCar(parts, s)

    if (fleet.playerCarId === live.id) {
      const c = drive.car
      c.x = live.x
      c.y = live.y
      c.z = live.z
      c.yaw = s.yaw
      c.speed = s.speed
      c.halfWidth = spec.collider.halfExtents[0] + 0.15
      c.halfLength = spec.collider.halfExtents[2] + 0.25
      const inside = boarding.phase === 'driving' && boarding.carId === live.id
      drive.fx.skid = inside ? s.skid : 0
      drive.fx.speed = s.speed
      const sy = Math.sin(s.yaw)
      const cy = Math.cos(s.yaw)
      const groundY = live.y + spec.collider.centreY - spec.collider.halfExtents[1] + 0.03
      for (let i = 0; i < 2; i++) {
        const lx = i === 0 ? REAR_X : -REAR_X
        drive.fx.rear[i * 3] = live.x + lx * cy + spec.axleRear * sy
        drive.fx.rear[i * 3 + 1] = groundY
        drive.fx.rear[i * 3 + 2] = live.z - lx * sy + spec.axleRear * cy
      }
      if (inside) {
        playerRig.position.set(live.x, live.y + 0.4, live.z)
        if (Math.abs(s.speed) > 1.5) {
          const target = s.yaw + (s.speed > 0 ? Math.PI : 0)
          cameraRig.yaw += wrap(target - cameraRig.yaw) * (1 - Math.exp(-2.2 * dt))
        }
      }
    }
  })

  const [hx, hy, hz] = spec.collider.halfExtents
  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" position={[entry.x, 0.6, entry.z]} rotation={[0, entry.yaw, 0]} colliders={false}>
      <CuboidCollider ref={colliderRef} args={[hx, hy, hz]} position={[0, spec.collider.centreY, 0]} />
      <VehicleModel spec={spec} paint={entry.paint} parts={parts} live={live} />
    </RigidBody>
  )
}
