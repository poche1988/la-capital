import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { cameraRig, consumeJump, consumePunch, input, isSprinting, readAxes, STICK_RUN } from '../input/input'
import { combat, hurtPlayer, inFront, PLAYER_MAX_HEALTH, queuePunch } from '../combat/combat'
import { gun } from '../combat/gun'
import { stepPlayerGun } from '../combat/playerGun'
import { sfx } from '../audio/sfx'
import type { Vec3 } from '../world/types'
import { Avatar } from './Avatar'
import { applyPose, useAvatarParts } from './avatarParts'
import { createPlayerController } from './characterController'
import { computePose, createLocomotion, updateLocomotion } from './locomotion'
import { locomotionDebug, playerRig } from './rig'
import { drive } from '../vehicle/vehicleStore'
import { boarding, boardingBusy, playerCar } from '../vehicle/fleet'
import { footCost } from '../vehicle/flight'
import { cityGround } from '../realWorld/cityGround'
import { HOLE, waterAt } from '../realWorld/waterField'
import { splash, wake } from '../realWorld/splashes'
import { body as stamina, lungSeconds, practise, run } from './skills'
import { breathe, MOUTH, publishBody, swim, SWIM_FAST, SWIM_SPEED, swims, swimStep } from './swim'

const WALK_SPEED = 4.5
const SPRINT_SPEED = 8
const AIM_SPEED = 2
const ACCELERATION = 14
const GRAVITY = 26
const JUMP_SPEED = 8.5
const CAPSULE_HALF_HEIGHT = 0.45
const CAPSULE_RADIUS = 0.35
/** Distance from the capsule centre down to the feet. */
const FEET_OFFSET = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS
const FALL_LIMIT = -20
/** Seconds knocked out before waking up at the spawn point. */
const KNOCKOUT_TIME = 3.4
/** Punches turn the player towards the nearest pedestrian within this range and half-angle. */
const AIM_RANGE = 2.6
const AIM_CONE = 1.2
const BACK_AIM_RANGE = 1.8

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
  const { world, rapier } = useRapier()
  const motion = useRef({ vx: 0, vy: 0, vz: 0, facing: 0, grounded: false, wet: false, stroke: 0 })
  const locomotion = useRef(createLocomotion())
  const aim = useRef(0)
  const placedAt = useRef(spawn)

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

  useFrame(({ camera }, delta) => {
    const body = bodyRef.current
    const collider = colliderRef.current
    const controller = controllerRef.current
    if (!body || !collider || !controller) return

    const dt = Math.min(delta, 0.05)
    const m = motion.current
    const groundUnder = (x: number, z: number): number => {
      const from = Math.max(0, playerRig.position.y) + 1.6
      const hit = world.castRay(new rapier.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), from + 2.4, true, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC)
      return hit ? from - hit.timeOfImpact : 0
    }

    const wakeUp = (): void => {
      body.setTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] }, true)
      body.setNextKinematicTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] })
      Object.assign(combat.player, { downT: -1, health: PLAYER_MAX_HEALTH, hurtT: 99, rollT: 99, fall: null })
      Object.assign(swim, { on: false, deep: 0, vy: 0, under: false, breath: 1 })
      stamina.stamina = 1
      stamina.spent = false
      m.vx = m.vy = m.vz = 0
    }

    // Another starting place was chosen while the city was already running behind the selector.
    if (placedAt.current !== spawn) {
      placedAt.current = spawn
      wakeUp()
    }
    if (drive.exitTo) {
      const e = drive.exitTo
      drive.exitTo = null
      const y = e.y + FEET_OFFSET + 0.03
      body.setTranslation({ x: e.x, y, z: e.z }, true)
      body.setNextKinematicTranslation({ x: e.x, y, z: e.z })
      m.vx = m.vy = m.vz = 0
    }
    const fallen = combat.player.fall
    /** Air in the lungs, for somebody whose mouth is under water or not. */
    const lungs = (under: boolean): void => {
      if (combat.player.downT >= 0) return
      const was = swim.under
      const before = swim.breath
      const lost = breathe(swim, under, lungSeconds(), dt)
      if (under) practise('lung', dt)
      else if (was && before < 0.7) sfx.gasp()
      if (lost > 0) {
        hurtPlayer(lost, 'TE AHOGASTE')
        sfx.hurt()
      }
    }
    publishBody(stamina.stamina)
    if (fallen || boarding.phase !== 'none') swim.on = false
    // In or on a vehicle, or tumbling, the capsule must not get in the way of anything.
    const solid = boarding.phase === 'none' && !fallen
    if (collider.isEnabled() !== solid) collider.setEnabled(solid)
    if (!solid) stepPlayerGun(dt, camera, false)
    if (fallen) {
      // Off a motorbike: the ragdoll moves the figure (Avatar.tsx); the body waits where it will get up.
      const at = fallen.stand
      if (at) {
        const y = groundUnder(at.x, at.z) + FEET_OFFSET + 0.02
        body.setTranslation({ x: at.x, y, z: at.z }, true)
        body.setNextKinematicTranslation({ x: at.x, y, z: at.z })
        m.facing = at.yaw
        playerRig.position.x += (at.x - playerRig.position.x) * (1 - Math.exp(-5 * dt))
        playerRig.position.z += (at.z - playerRig.position.z) * (1 - Math.exp(-5 * dt))
        playerRig.position.y += (y - FEET_OFFSET - playerRig.position.y) * (1 - Math.exp(-5 * dt))
      }
      m.vx = m.vy = m.vz = 0
      combat.player.facing = m.facing
      input.punchQueued = input.jumpQueued = false
      applyPose(parts, computePose(locomotion.current), m.facing)
      if (parts.root.current) parts.root.current.visible = true
      const P = combat.player
      if (P.downT >= 0) {
        P.downT += dt
        if (P.downT > KNOCKOUT_TIME) wakeUp()
      }
      return
    }
    if (boarding.phase === 'driving') {
      // The car drives playerRig and shows the player at the wheel. The body waits high above it: the car's own
      // collision query would run into it, even with its collider off. Getting out brings it back before it shows.
      const c = drive.car
      body.setNextKinematicTranslation({ x: c.x, y: c.y + 60, z: c.z })
      if (parts.root.current) parts.root.current.visible = false
      m.vx = m.vy = m.vz = 0
      run(false, dt)
      // Shut in a car that goes under, the air runs out as well.
      const v = playerCar()
      lungs(!!v && v.flood.draft > v.spec.seat[1] + 1.15 && (!!v.spec.open || v.flood.water > 0.6))
      return
    }
    if (boardingBusy()) {
      // Getting in or out: the sequence (boardingLogic.ts) walks the player to the door, into the seat and back.
      body.setNextKinematicTranslation({ x: boarding.x, y: boarding.y + FEET_OFFSET, z: boarding.z })
      if (parts.root.current) parts.root.current.visible = boarding.onFoot
      m.vx = m.vy = m.vz = 0
      m.facing = boarding.facing
      combat.player.facing = m.facing
      input.punchQueued = input.jumpQueued = false
      updateLocomotion(locomotion.current, { speed: 0, grounded: true, vy: 0 }, dt)
      applyPose(parts, computePose(locomotion.current), m.facing)
      // The camera follows the feet; while seated the car takes over (Vehicle.tsx).
      if (boarding.onFoot) playerRig.position.set(boarding.x, boarding.y, boarding.z)
      return
    }
    if (parts.root.current) parts.root.current.visible = true

    const P = combat.player
    if (P.downT >= 0) {
      // Knocked out: lie still, then wake up at the spawn point with full health.
      P.downT += dt
      input.punchQueued = input.jumpQueued = false
      if (P.downT > KNOCKOUT_TIME) wakeUp()
    }
    const down = P.downT >= 0
    P.rollT += dt

    // ---- In the water: wading while it is shallow, swimming once it is not ----
    const here0 = body.translation()
    const feet = here0.y - FEET_OFFSET
    const water = waterAt(here0.x, here0.z)
    const deep = water ? water.surface - feet : 0
    const wading = water !== null && deep > 0
    const swam = swim.on
    swim.on = wading && swims(swam, swam ? swim.deep : deep, water.depth)
    if (wading && !m.wet && m.vy < -4) {
      splash(here0.x, here0.z, water.surface, Math.min(1, -m.vy / 20))
      sfx.splash(Math.min(1, -m.vy / 18))
    }
    m.wet = wading
    if (swim.on && !swam) {
      swim.deep = deep
      swim.vy = m.vy * 0.4
      P.punchT = -1
    }
    lungs(wading && deep > MOUTH)
    const aiming = stepPlayerGun(dt, camera, !down && !swim.on)
    if (swim.on) input.punchQueued = input.jumpQueued = false
    if (!down && consumePunch() && queuePunch()) {
      sfx.swing()
      // Light auto-aim: turn to the closest pedestrian roughly ahead (makes touch fighting workable).
      // Someone ahead within AIM_RANGE wins; otherwise anyone within BACK_AIM_RANGE in any direction.
      const here = playerRig.position
      let best = AIM_RANGE
      let ahead = false
      const consider = (x: number, z: number): void => {
        const d = Math.hypot(x - here.x, z - here.z)
        const front = inFront(here.x, here.z, m.facing, x, z, AIM_RANGE, AIM_CONE)
        if (!front && (ahead || d > BACK_AIM_RANGE)) return
        if (front && !ahead) best = AIM_RANGE
        if (d >= best) return
        best = d
        ahead = front
        aim.current = Math.atan2(x - here.x, z - here.z)
      }
      for (const t of combat.nearby) if (!combat.removed.has(t.id)) consider(t.x, t.z)
      for (const a of combat.actors) consider(a.x, a.z)
      if (best < AIM_RANGE) {
        // Turn and step into the punch so a moving target can still be reached.
        m.facing = aim.current
        const lunge = Math.min(6, Math.max(0, best - 0.8) * 8)
        m.vx = Math.sin(m.facing) * lunge
        m.vz = Math.cos(m.facing) * lunge
      }
    }
    const punching = P.punchT >= 0

    const axes = down ? { x: 0, z: 0 } : readAxes(input.keys)
    const sin = Math.sin(cameraRig.yaw)
    const cos = Math.cos(cameraRig.yaw)
    let dirX = axes.x * cos - axes.z * sin
    let dirZ = -axes.x * sin - axes.z * cos
    const length = Math.hypot(dirX, dirZ)
    if (length > 1) {
      dirX /= length
      dirZ /= length
    }
    const wants = length > 0.1 && !aiming && (swim.on ? input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || Math.hypot(input.stick.x, input.stick.z) >= STICK_RUN : isSprinting(input.keys))
    const fast = run(wants, dt, swim.on ? 1.4 : 1)
    const slowed = wading ? 1 - 0.55 * Math.min(1, deep / 1.2) : 1
    const speed = swim.on ? (fast ? SWIM_FAST : SWIM_SPEED) : (aiming ? AIM_SPEED : fast ? SPRINT_SPEED : WALK_SPEED) * (punching ? 0.25 : 1) * slowed
    const accel = swim.on ? 2.6 : punching ? ACCELERATION * 0.35 : ACCELERATION
    const blend = 1 - Math.exp(-accel * dt)
    m.vx += (dirX * speed - m.vx) * blend
    m.vz += (dirZ * speed - m.vz) * blend

    if (consumeJump() && m.grounded && !down) m.vy = JUMP_SPEED
    m.vy -= GRAVITY * dt

    const desired = { x: m.vx * dt, y: m.vy * dt, z: m.vz * dt }
    const ahead = wading ? waterAt(here0.x + desired.x, here0.z + desired.z) : null
    if (swim.on && water) {
      const dive = down ? 0 : input.diveHeld || input.keys.has('KeyF') ? 1 : input.keys.has('Space') ? -1 : 0
      swimStep(swim, dive, water.depth, dt)
      desired.y = (ahead ?? water).surface - swim.deep - feet
      m.vy = 0
      const pace = Math.hypot(m.vx, m.vz)
      if (!swim.under) wake(-1, here0.x, here0.z, water.surface, pace * 0.5, dt)
      m.stroke += dt * (0.4 + pace * 0.2)
      if (m.stroke > 1) {
        m.stroke = 0
        if (pace > 0.6) sfx.stroke()
      }
    } else if (!wading && feet < 0) desired.y = Math.max(desired.y, 0.01 - feet) // stepping out of a pond
    // The city stands on one flat plane; where there is water it has a hole, with a bed of its own.
    controller.computeColliderMovement(collider, desired, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, water && deep > -HOLE ? (c) => c.handle !== cityGround.handle : undefined)
    const move = controller.computedMovement()
    const p = body.translation()
    const next = { x: p.x + move.x, y: p.y + move.y, z: p.z + move.z }
    m.grounded = controller.computedGrounded()
    if (wading) {
      const bed = (ahead?.bed ?? 0) + FEET_OFFSET
      if (next.y <= bed + 0.01) {
        next.y = Math.max(next.y, bed)
        m.grounded = true
      }
      if (swim.on) m.grounded = false
    }
    body.setNextKinematicTranslation(next)

    if (m.grounded && m.vy < 0) {
      if (!wading && m.vy < -11.5) {
        // A high jump ends in a roll; a higher one hurts.
        P.rollT = 0
        sfx.fall(0.7)
        const cost = footCost(-m.vy)
        if (cost > 0) hurtPlayer(cost)
      }
      m.vy = 0
    }
    if (move.y < desired.y - 1e-4 && m.vy > 0) m.vy = 0 // bumped a ceiling

    if (p.y < FALL_LIMIT) {
      body.setTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] }, true)
      body.setNextKinematicTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] })
      m.vx = m.vy = m.vz = 0
    }

    const horizontalSpeed = Math.hypot(m.vx, m.vz)
    let legs = 0
    if (aiming) {
      m.facing += wrapAngle(gun.yaw - m.facing) * (1 - Math.exp(-24 * dt))
      if (horizontalSpeed > 0.4) {
        const off = wrapAngle(Math.atan2(m.vx, m.vz) - m.facing)
        gun.back = Math.abs(off) > 1.75
        legs = Math.max(-1, Math.min(1, gun.back ? wrapAngle(off + Math.PI) : off))
      }
    } else if (horizontalSpeed > 0.3 && !punching) {
      const target = Math.atan2(m.vx, m.vz)
      m.facing += wrapAngle(target - m.facing) * (1 - Math.exp(-12 * dt))
    }
    gun.legs += (legs - gun.legs) * (1 - Math.exp(-10 * dt))
    updateLocomotion(locomotion.current, locomotionDebug.override ?? { speed: horizontalSpeed, grounded: m.grounded || swim.on, vy: m.vy }, dt)
    applyPose(parts, computePose(locomotion.current), m.facing + gun.legs)
    P.facing = m.facing

    const root = parts.root.current
    root?.getWorldPosition(playerRig.position)
  })

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" position={[spawn[0], spawn[1], spawn[2]]} colliders={false}>
      <CapsuleCollider ref={colliderRef} args={[CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS]} />
      <group position={[0, -FEET_OFFSET, 0]}>
        <Suspense fallback={null}>
          <Avatar locomotion={locomotion} parts={parts} />
        </Suspense>
      </group>
    </RigidBody>
  )
}


