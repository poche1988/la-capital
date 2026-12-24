import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import { cameraRig, consumeInteract, input, readAxes } from '../input/input'
import { createPlayerController } from '../player/characterController'
import { playerRig } from '../player/rig'
import { CarModel } from './CarModel'
import { applyCar, CAR_COLLIDER, useCarParts } from './carParts'
import { COMPACT_CAR, createCar, forward, stepCar, travelYaw } from './dynamics'
import { weather } from '../weather/weather'
import { drive, useVehicleHud } from './vehicleStore'

const GRAVITY = 26
const ENTER_RANGE = 3.6
const MAX_EXIT_SPEED = 5
const CHASE_DISTANCE = 8.5
/** Rear wheel contact points in the car frame (x right-ish, z forward). */
const REAR = { x: 0.74, z: -1.32 }

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

interface Props {
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly paint?: string
}

/** A car the player can get into with E: W/S throttle and brake/reverse, A/D steer. Collides with the world. */
export function DrivableCar({ x, z, yaw, paint = '#2b5d8a' }: Props) {
  const bodyRef = useRef<RapierRigidBody>(null)
  const colliderRef = useRef<RapierCollider>(null)
  const parts = useCarParts()
  const { world, rapier } = useRapier()
  const controller = useRef<ReturnType<typeof createPlayerController<ReturnType<typeof world.createCharacterController>>> | null>(null)
  const car = useRef(createCar(yaw))
  const vy = useRef(0)
  const previousDistance = useRef(cameraRig.distance)
  const hud = useRef({ near: false, driving: false, kmh: 0 })

  useEffect(() => {
    const c = createPlayerController(world)
    controller.current = c
    return () => {
      world.removeCharacterController(c)
      controller.current = null
      drive.driving = false
    }
  }, [world])

  useFrame(({ clock: _clock }, delta) => {
    const body = bodyRef.current
    const collider = colliderRef.current
    const cc = controller.current
    if (!body || !collider || !cc) return
    const dt = Math.min(delta, 0.05)
    const s = car.current
    const p = body.translation()

    if (drive.driving) {
      if (consumeInteract() && Math.abs(s.speed) < MAX_EXIT_SPEED) {
        drive.driving = false
        // Step out on the driver's (left) side.
        drive.exitTo = { x: p.x + Math.cos(s.yaw) * 2.4, y: p.y + 1.2, z: p.z - Math.sin(s.yaw) * 2.4 }
        cameraRig.distance = previousDistance.current
      }
    } else if (consumeInteract() && Math.hypot(playerRig.position.x - p.x, playerRig.position.z - p.z) < ENTER_RANGE) {
      drive.driving = true
      previousDistance.current = cameraRig.distance
      cameraRig.distance = CHASE_DISTANCE
    }

    const axes = readAxes(input.keys)
    // Wet streets hold less: longer stops, easier slides. Space is the handbrake.
    const grip = 1 - 0.4 * weather.wet
    const controls = drive.driving ? { throttle: axes.z, steer: -axes.x, handbrake: input.keys.has('Space'), grip } : { throttle: 0, steer: 0, grip }
    // An empty, parked car holds still instead of rolling forever.
    if (!drive.driving && Math.abs(s.speed) < 3) s.speed *= Math.exp(-4 * dt)
    stepCar(s, controls, COMPACT_CAR, dt)
    s.speed *= drive.bump
    drive.bump = 1

    const [fx, fz] = forward(travelYaw(s))
    const desired = { x: fx * s.speed * dt, y: vy.current * dt, z: fz * s.speed * dt }
    vy.current -= GRAVITY * dt
    // Bodies on the road (ragdolls) are pushed by the car instead of stopping it.
    cc.computeColliderMovement(collider, desired, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC)
    const move = cc.computedMovement()
    const planned = Math.hypot(desired.x, desired.z)
    if (planned > 1e-4) {
      const ratio = Math.min(1, Math.hypot(move.x, move.z) / planned)
      if (ratio < 0.85) s.speed *= 0.35 + 0.65 * ratio // hit something: lose speed
    }
    if (cc.computedGrounded() && vy.current < 0) vy.current = 0
    body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z })
    const h = s.yaw / 2
    body.setNextKinematicRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) })
    applyCar(parts, s)

    drive.car.x = p.x
    drive.car.y = p.y
    drive.car.z = p.z
    drive.car.yaw = s.yaw
    drive.car.speed = s.speed
    const fxState = drive.fx
    fxState.skid = drive.driving ? s.skid : 0
    fxState.speed = s.speed
    const sy = Math.sin(s.yaw)
    const cy = Math.cos(s.yaw)
    const groundY = p.y + CAR_COLLIDER.centreY - CAR_COLLIDER.halfExtents[1] + 0.03
    for (let i = 0; i < 2; i++) {
      const lx = i === 0 ? REAR.x : -REAR.x
      fxState.rear[i * 3] = p.x + lx * cy + REAR.z * sy
      fxState.rear[i * 3 + 1] = groundY
      fxState.rear[i * 3 + 2] = p.z - lx * sy + REAR.z * cy
    }

    if (drive.driving) {
      playerRig.position.set(p.x, p.y + 0.4, p.z)
      if (Math.abs(s.speed) > 1.5) {
        const target = s.yaw + (s.speed > 0 ? Math.PI : 0)
        cameraRig.yaw += wrap(target - cameraRig.yaw) * (1 - Math.exp(-2.2 * dt))
      }
    }

    const near = !drive.driving && Math.hypot(playerRig.position.x - p.x, playerRig.position.z - p.z) < ENTER_RANGE
    const kmh = Math.round(Math.abs(s.speed) * 3.6)
    const h0 = hud.current
    if (near !== h0.near || drive.driving !== h0.driving || kmh !== h0.kmh) {
      hud.current = { near, driving: drive.driving, kmh }
      useVehicleHud.getState().set({ nearCar: near, driving: drive.driving, kmh })
    }
  })

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" position={[x, 0.6, z]} rotation={[0, yaw, 0]} colliders={false}>
      <CuboidCollider ref={colliderRef} args={[...CAR_COLLIDER.halfExtents]} position={[0, CAR_COLLIDER.centreY, 0]} />
      <CarModel headlights parts={parts} paint={paint} />
    </RigidBody>
  )
}
