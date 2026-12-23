import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { cameraRig, consumeJump, input, isSprinting, readAxes } from '../input/input'
import type { Vec3 } from '../world/types'
import { Avatar } from './Avatar'
import { applyPose, useAvatarParts } from './avatarParts'
import { createPlayerController } from './characterController'
import { computePose, createLocomotion, updateLocomotion } from './locomotion'
import { locomotionDebug, playerRig } from './rig'
import { drive } from '../vehicle/vehicleStore'

const WALK_SPEED = 4.5
const SPRINT_SPEED = 8
const ACCELERATION = 14
const GRAVITY = 26
const JUMP_SPEED = 8.5
const CAPSULE_HALF_HEIGHT = 0.45
const CAPSULE_RADIUS = 0.35
/** Distance from the capsule centre down to the feet. */
const FEET_OFFSET = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS
const FALL_LIMIT = -20

type World = ReturnType<typeof useRapier>['world']
type CharacterController = ReturnType<World['createCharacterController']>

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

interface Props {
  readonly spawn: Vec3
}

/** Kinematic third-person character: camera-relative WASD, sprint, jump, steps over kerbs, respawns if it falls. */
export function PlayerController({ spawn }: Props) {
  const bodyRef = useRef<RapierRigidBody>(null)
  const colliderRef = useRef<RapierCollider>(null)
  const controllerRef = useRef<CharacterController | null>(null)
  const parts = useAvatarParts()
  const { world } = useRapier()
  const motion = useRef({ vx: 0, vy: 0, vz: 0, facing: 0, grounded: false })
  const locomotion = useRef(createLocomotion())

  // Streaming reads the rig before the first frame of the character controller.
  useLayoutEffect(() => {
    playerRig.position.set(spawn[0], spawn[1] - FEET_OFFSET, spawn[2])
  }, [spawn])

  useEffect(() => {
    const controller = createPlayerController(world)
    controllerRef.current = controller
    return () => {
      world.removeCharacterController(controller)
      controllerRef.current = null
    }
  }, [world])

  useEffect(() => {
    playerRig.body = bodyRef.current
    return () => {
      playerRig.body = null
    }
  }, [])

  useFrame((_, delta) => {
    const body = bodyRef.current
    const collider = colliderRef.current
    const controller = controllerRef.current
    if (!body || !collider || !controller) return

    const dt = Math.min(delta, 0.05)
    const m = motion.current

    if (drive.exitTo) {
      const e = drive.exitTo
      drive.exitTo = null
      body.setTranslation({ x: e.x, y: e.y, z: e.z }, true)
      body.setNextKinematicTranslation({ x: e.x, y: e.y, z: e.z })
      m.vx = m.vy = m.vz = 0
    }
    if (drive.driving) {
      // Parked high above the car so the car's own collision query ignores the player; the car drives playerRig.
      const c = drive.car
      body.setNextKinematicTranslation({ x: c.x, y: c.y + 60, z: c.z })
      if (parts.root.current) parts.root.current.visible = false
      m.vx = m.vy = m.vz = 0
      return
    }
    if (parts.root.current) parts.root.current.visible = true

    const axes = readAxes(input.keys)
    const sin = Math.sin(cameraRig.yaw)
    const cos = Math.cos(cameraRig.yaw)
    let dirX = axes.x * cos - axes.z * sin
    let dirZ = -axes.x * sin - axes.z * cos
    const length = Math.hypot(dirX, dirZ)
    if (length > 1) {
      dirX /= length
      dirZ /= length
    }
    const speed = isSprinting(input.keys) ? SPRINT_SPEED : WALK_SPEED
    const blend = 1 - Math.exp(-ACCELERATION * dt)
    m.vx += (dirX * speed - m.vx) * blend
    m.vz += (dirZ * speed - m.vz) * blend

    if (consumeJump() && m.grounded) m.vy = JUMP_SPEED
    m.vy -= GRAVITY * dt

    const desired = { x: m.vx * dt, y: m.vy * dt, z: m.vz * dt }
    controller.computeColliderMovement(collider, desired)
    const move = controller.computedMovement()
    const p = body.translation()
    body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z })

    m.grounded = controller.computedGrounded()
    if (m.grounded && m.vy < 0) m.vy = 0
    if (move.y < desired.y - 1e-4 && m.vy > 0) m.vy = 0 // bumped a ceiling

    if (p.y < FALL_LIMIT) {
      body.setTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] }, true)
      body.setNextKinematicTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] })
      m.vx = m.vy = m.vz = 0
    }

    const horizontalSpeed = Math.hypot(m.vx, m.vz)
    if (horizontalSpeed > 0.3) {
      const target = Math.atan2(m.vx, m.vz)
      m.facing += wrapAngle(target - m.facing) * (1 - Math.exp(-12 * dt))
    }
    updateLocomotion(locomotion.current, locomotionDebug.override ?? { speed: horizontalSpeed, grounded: m.grounded, vy: m.vy }, dt)
    applyPose(parts, computePose(locomotion.current), m.facing)

    const root = parts.root.current
    root?.getWorldPosition(playerRig.position)
  })

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" position={[spawn[0], spawn[1], spawn[2]]} colliders={false}>
      <CapsuleCollider ref={colliderRef} args={[CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS]} />
      <group position={[0, -FEET_OFFSET, 0]}>
        <Avatar locomotion={locomotion} parts={parts} />
      </group>
    </RigidBody>
  )
}


