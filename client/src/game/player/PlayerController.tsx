import { useFrame } from '@react-three/fiber'
import { resolvedPace } from './gait'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { cameraRig, consumeJump, consumePunch, input, isSprinting, isTouchDevice, readAxes, STICK_RUN } from '../input/input'
import { combat, hurtPlayer, inFront, PLAYER_MAX_HEALTH, queuePunch } from '../combat/combat'
import { CHARGE, DODGE } from '../combat/moves'
import { climbAt, climbTime, CLIMB_MAX, CLIMB_MIN, grip, newJumper, stepJump } from './jump'
import { gun } from '../combat/gun'
import { stepPlayerGun } from '../combat/playerGun'
import { isSpray, tools } from '../combat/tools'
import { sfx } from '../audio/sfx'
import { surroundings } from '../audio/streetVoices'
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
import { reliefAt } from '../../world/relief'
import { fly, STRAP, unstrap } from '../fly/fly'
import { stepFlight, stepRun, strikeWall, touchDown } from '../fly/glider'
import { splash, wake } from '../realWorld/splashes'
import { body as stamina, lungSeconds, practise, run } from './skills'
import { breathe, MOUTH, publishBody, swim, SWIM_FAST, SWIM_SPEED, swims, swimStep } from './swim'

const WALK_SPEED = 4.5
const SPRINT_SPEED = 8
const AIM_SPEED = 2
const GUARD_SPEED = 2.1
const ACCELERATION = 14
const GRAVITY = 26
const CAPSULE_HALF_HEIGHT = 0.45
const CAPSULE_RADIUS = 0.35
/** Distance from the capsule centre down to the feet. */
const FEET_OFFSET = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS
const FALL_LIMIT = -20
/** Seconds knocked out before waking up at the spawn point. */
const KNOCKOUT_TIME = 3.4
/** Punches turn the player towards the nearest pedestrian within this range and half-angle. */
const AIM_RANGE = 3
/** Seconds a blow asked for too early waits for its turn, and how near a foe has to be to be faced. */
const BLOW_WAIT = 0.28
const SQUARE_UP = 3.6
const DODGE_SPEED = 7.4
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
  const motion = useRef({ vx: 0, vy: 0, vz: 0, facing: 0, grounded: false, wet: false, stroke: 0, stride: 0 })
  const locomotion = useRef(createLocomotion())
  const aim = useRef(0)
  const jumper = useRef(newJumper())
  const fight = useRef({ asked: 9, dodgeX: 0, dodgeZ: 0 })
  const climb = useRef<{ t: number; time: number; from: Vec3; to: Vec3; up: number } | null>(null)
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

  /** With the paramotor on: glider.ts flies it, and the body goes where nothing is in the way. */
  const pilot = (dt: number, body: RapierRigidBody, collider: RapierCollider, controller: CharacterController): void => {
    const m = motion.current
    const g = fly.glide
    fly.t += dt
    input.punchQueued = input.jumpQueued = false
    const axes = fly.t < STRAP ? { x: 0, z: 0 } : readAxes(input.keys)
    const hands = { gas: axes.z, turn: -axes.x, dive: input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.diveHeld }
    const p = body.translation()
    const feet = p.y - FEET_OFFSET
    const level = reliefAt(p.x, p.z)
    if (g.phase === 'air') stepFlight(g, hands, feet + level, dt)
    else {
      stepRun(g, hands, dt)
      m.vy -= GRAVITY * dt
    }
    const flying = g.phase === 'air'
    const [vx, vz] = [Math.sin(g.yaw) * g.v, Math.cos(g.yaw) * g.v]
    // Flying keeps its height over the plain, whatever the ground below does.
    const rise = reliefAt(p.x + vx * dt, p.z + vz * dt) - level
    const desired = { x: vx * dt, y: flying ? g.vy * dt - rise : m.vy * dt, z: vz * dt }
    const water = waterAt(p.x, p.z)
    const hole = water !== null && feet < water.surface + HOLE
    controller.computeColliderMovement(collider, desired, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, hole ? (c) => c.handle !== cityGround.handle : undefined)
    const move = controller.computedMovement()
    m.grounded = controller.computedGrounded()
    body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z })
    const hurt = (harm: number): void => {
      if (harm <= 0) return
      hurtPlayer(harm)
      sfx.hurt()
      combat.shake = Math.max(combat.shake, 0.25)
    }
    const planned = Math.hypot(desired.x, desired.z)
    if (planned > 1e-4 && Math.hypot(move.x, move.z) < planned * 0.5) {
      if (flying) hurt(strikeWall(g, g.v))
      else g.v *= 0.4
    }
    if (flying && m.grounded && g.vy <= 0) {
      const sink = -g.vy
      sfx.land(Math.min(1, sink / 10), 0)
      hurt(touchDown(g, sink))
      m.vy = 0
    } else if (!flying && m.grounded) {
      if (m.vy < -11.5) hurt(footCost(-m.vy))
      m.vy = 0
    } else if (!flying && m.vy < -2.5 && g.inflate > 0.6) {
      // Off the edge of a roof with the wing up.
      g.phase = 'air'
      g.vy = m.vy
    }
    if (water && feet < water.surface - 0.3) {
      splash(p.x, p.z, water.surface, 0.8)
      sfx.splash(0.8)
      m.vx = vx * 0.3
      m.vz = vz * 0.3
      combat.note = { text: 'Al agua: el paramotor vuelve al bar del laguito', until: performance.now() + 3500 }
      unstrap(true)
      return
    }
    fly.height = feet + move.y
    m.vx = vx
    m.vz = vz
    m.facing = combat.player.facing = g.yaw
    updateLocomotion(locomotion.current, { speed: g.v, grounded: true, vy: 0 }, dt)
    applyPose(parts, computePose(locomotion.current), g.yaw)
    parts.root.current?.getWorldPosition(playerRig.position)
  }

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

    /** Something to climb right ahead: the top of a wall, a fence, a bench or a container, with room to stand on it. */
    const ledge = (x: number, feet: number, z: number, yaw: number): { x: number; z: number; edgeX: number; edgeZ: number; height: number } | null => {
      const flags = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
      const cast = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): number | null =>
        world.castRay(new rapier.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }), far, true, flags, undefined, undefined, playerRig.body ?? undefined)?.timeOfImpact ?? null
      let near = Infinity
      for (const h of [0.4, 0.9, 1.5, 2.1]) near = Math.min(near, cast(x, feet + h, z, s, 0, c, 0.95) ?? Infinity)
      if (near === Infinity) return null
      const over = near + 0.34
      const top = cast(x + s * over, feet + CLIMB_MAX + 0.1, z + c * over, 0, -1, 0, CLIMB_MAX)
      // Zero: still inside the wall, which goes on upwards.
      if (top === null || top < 0.02) return null
      const height = CLIMB_MAX + 0.1 - top
      if (height < CLIMB_MIN) return null
      const y = feet + height
      if (cast(x + s * over, y + 0.1, z + c * over, 0, 1, 0, 1.6) !== null || cast(x, feet + 1, z, 0, 1, 0, height + 0.8) !== null || cast(x, y + 0.9, z, s, 0, c, over + 0.2) !== null) return null
      return { x: x + s * over, z: z + c * over, edgeX: x + s * near, edgeZ: z + c * near, height }
    }

    const wakeUp = (): void => {
      body.setTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] }, true)
      body.setNextKinematicTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] })
      Object.assign(combat.player, { downT: -1, health: PLAYER_MAX_HEALTH, hurtT: 99, rollT: 99, fall: null })
      Object.assign(swim, { on: false, deep: 0, vy: 0, under: false, breath: 1 })
      stamina.stamina = 1
      stamina.spent = false
      climb.current = combat.player.climb = null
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
    // Knocked out or thrown about, nobody keeps flying.
    if (fly.on && (fallen || combat.player.downT >= 0 || boarding.phase !== 'none')) {
      if (fly.glide.phase === 'air') m.vy = fly.glide.vy
      unstrap(true)
    }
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
      if (!playerCar()?.spec.bike) run(false, dt) // on a bicycle the legs work (Vehicle.tsx)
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
    if (fly.on) {
      stepPlayerGun(dt, camera, false)
      run(false, dt)
      pilot(dt, body, collider, controller)
      return
    }

    const P = combat.player
    if (P.downT >= 0) {
      // Knocked out: lie still, then wake up at the spawn point with full health.
      P.downT += dt
      input.punchQueued = input.jumpQueued = false
      if (P.downT > KNOCKOUT_TIME) wakeUp()
    }
    const down = P.downT >= 0
    P.rollT += dt
    P.jumpT += dt
    P.landT += dt
    P.dodgeT += dt
    fight.current.asked += dt
    const up = climb.current
    if (up) {
      // Over the wall: hands on the edge, up and then across, whatever the keys say.
      up.t += dt
      const k = Math.min(1, up.t / up.time)
      const at = climbAt(k)
      body.setNextKinematicTranslation({ x: up.from[0] + (up.to[0] - up.from[0]) * at.ahead, y: up.from[1] + up.up * at.up, z: up.from[2] + (up.to[2] - up.from[2]) * at.ahead })
      if (P.climb) P.climb.k = k
      input.punchQueued = input.jumpQueued = false
      m.vy = 0
      if (k >= 1 || down) {
        climb.current = P.climb = null
        m.vx = Math.sin(m.facing) * 2.5
        m.vz = Math.cos(m.facing) * 2.5
      }
      P.facing = m.facing
      updateLocomotion(locomotion.current, { speed: 1, grounded: true, vy: 0 }, dt)
      applyPose(parts, computePose(locomotion.current), m.facing)
      parts.root.current?.getWorldPosition(playerRig.position)
      return
    }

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
    const pace = Math.hypot(m.vx, m.vz)
    if (consumePunch()) fight.current.asked = 0
    if (!down && fight.current.asked < BLOW_WAIT && queuePunch(m.grounded && pace > CHARGE)) {
      fight.current.asked = 9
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
        const lunge = Math.min(7.5, Math.max(0, best - 0.9) * 8)
        m.vx = Math.sin(m.facing) * lunge
        m.vz = Math.cos(m.facing) * lunge
      }
      if (P.move === 'flying') {
        // The run goes into it.
        m.vx = Math.sin(m.facing) * Math.max(pace, 7)
        m.vz = Math.cos(m.facing) * Math.max(pace, 7)
        m.vy = 4.2
        m.grounded = false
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
    // ---- Fists up: slow and square to whoever is in front; a jump from there is a dodge ----
    const foe = combat.foe && combat.foe.dist < SQUARE_UP ? combat.foe : null
    const guard = !down && !swim.on && !gun.drawn && !isSpray(tools.held) && !punching && m.grounded && (input.aimHeld || input.guardHeld || input.keys.has('KeyX'))
    P.guardT = guard ? Math.max(0, P.guardT) + (P.guardT < 0 ? 0 : dt) : -1
    if (guard && P.dodgeT > DODGE + 0.15 && input.jumpQueued) {
      input.jumpQueued = false
      const back = foe ? Math.atan2(here0.x - foe.x, here0.z - foe.z) : m.facing + Math.PI
      const way = length > 0.1 ? Math.atan2(dirX, dirZ) : back
      Object.assign(fight.current, { dodgeX: Math.sin(way) * DODGE_SPEED, dodgeZ: Math.cos(way) * DODGE_SPEED })
      P.dodgeT = P.rollT = 0
      m.facing = way
      sfx.swing()
    }
    const dodging = P.dodgeT < DODGE
    P.stance += ((guard ? 1 : foe && pace < 5 && !aiming && !gun.drawn ? 0.5 : 0) - P.stance) * (1 - Math.exp(-14 * dt))
    const wants = length > 0.1 && !aiming && !guard && (swim.on ? input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || Math.hypot(input.stick.x, input.stick.z) >= STICK_RUN : isSprinting(input.keys))
    const fast = run(wants, dt, swim.on ? 1.4 : 1)
    const slowed = wading ? 1 - 0.55 * Math.min(1, deep / 1.2) : 1
    const speed = swim.on ? (fast ? SWIM_FAST : SWIM_SPEED) : (aiming ? AIM_SPEED : guard ? GUARD_SPEED : fast ? SPRINT_SPEED : WALK_SPEED) * (punching ? 0.25 : 1) * slowed
    const turning = length > 0.1 && pace > 3 && (dirX * m.vx + dirZ * m.vz) / pace < 0.2
    const flying = punching && P.move === 'flying'
    const accel = swim.on ? 2.6 : flying ? 0.6 : punching ? ACCELERATION * 0.35 : grip(m.grounded, length > 0.1, turning)
    const blend = 1 - Math.exp(-accel * dt)
    // In the air the run carries on; the keys only bend it.
    if (m.grounded || length > 0.1 || swim.on) {
      m.vx += (dirX * speed - m.vx) * blend
      m.vz += (dirZ * speed - m.vz) * blend
    }
    if (dodging) {
      const fade = 1 - 0.6 * (P.dodgeT / DODGE)
      m.vx = fight.current.dodgeX * fade
      m.vz = fight.current.dodgeZ * fade
    }
    if (P.knock.x || P.knock.z) {
      m.vx += P.knock.x
      m.vz += P.knock.z
      P.knock.x = P.knock.z = 0
    }

    const asked = consumeJump()
    const heading = length > 0.1 ? Math.atan2(dirX, dirZ) : m.facing
    const held = isTouchDevice || input.keys.has('Space')
    const edge = !down && !swim.on && !punching && (asked || (!m.grounded && held && length > 0.1)) ? ledge(here0.x, feet, here0.z, heading) : null
    if (edge) {
      jumper.current = newJumper()
      climb.current = { t: 0, time: climbTime(edge.height), from: [here0.x, here0.y, here0.z], to: [edge.x, 0, edge.z], up: edge.height + 0.04 }
      P.climb = { k: 0, x: edge.edgeX, y: feet + edge.height, z: edge.edgeZ, yaw: heading }
      m.facing = heading
      m.vx = m.vy = m.vz = 0
      sfx.swing()
      return
    }
    const leap = stepJump(jumper.current, m.vy, { grounded: m.grounded, asked, held, pace, able: !down && !swim.on && !dodging }, dt)
    m.vy = leap.vy
    if (leap.jumped) P.jumpT = 0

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
      if (m.vy < -5 && !wading) {
        P.landT = 0
        sfx.land(Math.min(0.35, -m.vy / 40))
      }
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

    const horizontalSpeed = resolvedPace(Math.hypot(m.vx, m.vz), move.x, move.z, dt)
    // Feet on the pavement or on the grass, one stride after another.
    if (m.grounded && !wading && !swim.on && !down && horizontalSpeed > 0.6) {
      m.stride += (horizontalSpeed * dt) / (0.5 + 0.17 * horizontalSpeed)
      if (m.stride > 1) {
        m.stride %= 1
        sfx.step(surroundings.grass, horizontalSpeed)
      }
    } else m.stride = 0.7
    let legs = 0
    if (aiming) {
      m.facing += wrapAngle(gun.yaw - m.facing) * (1 - Math.exp(-24 * dt))
      if (horizontalSpeed > 0.4) {
        const off = wrapAngle(Math.atan2(m.vx, m.vz) - m.facing)
        gun.back = Math.abs(off) > 1.75
        legs = Math.max(-1, Math.min(1, gun.back ? wrapAngle(off + Math.PI) : off))
      }
    } else if (foe && !punching && !dodging && (guard || horizontalSpeed < 1.2)) {
      const target = Math.atan2(foe.x - here0.x, foe.z - here0.z)
      m.facing += wrapAngle(target - m.facing) * (1 - Math.exp(-14 * dt))
    } else if (horizontalSpeed > 0.3 && !punching && !(guard && !foe)) {
      const target = Math.atan2(m.vx, m.vz)
      m.facing += wrapAngle(target - m.facing) * (1 - Math.exp(-12 * dt))
    }
    gun.legs += (legs - gun.legs) * (1 - Math.exp(-10 * dt))
    updateLocomotion(locomotion.current, locomotionDebug.override ?? { speed: horizontalSpeed, grounded: m.grounded || swim.on, vy: m.vy }, dt)
    applyPose(parts, computePose(locomotion.current), m.facing + gun.legs)
    P.facing = m.facing
    P.backwards = guard && horizontalSpeed > 0.3 && m.vx * Math.sin(m.facing) + m.vz * Math.cos(m.facing) < 0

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


