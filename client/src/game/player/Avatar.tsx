import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { Vector3, type Group } from 'three'
import { useEffect, useRef, type RefObject } from 'react'
import { GroundShade } from '../StreetKit'
import { combat } from '../combat/combat'
import { isCut, MOVES } from '../combat/moves'
import { guardPose, kickPose } from '../combat/poses'
import { playerRig } from './rig'
import { gaitRate } from './gait'
import type { AvatarParts } from './avatarParts'
import type { LocomotionState } from './locomotion'
import { RISE_TIME, useHero, type UpperBody } from './humans'
import { gun } from '../combat/gun'
import { isSpray, paintOf, tools } from '../combat/tools'
import { coloursOf, useCast } from './cast'
import { sfx } from '../audio/sfx'
import { waterAt } from '../realWorld/waterField'
import { splash } from '../realWorld/splashes'
import { drive } from '../vehicle/vehicleStore'
import { FLOAT, START, swim } from './swim'
import { fly } from '../fly/fly'
import { applyHolds, boarding, boardingBusy } from '../vehicle/fleet'
import { createRagdoll, type Ragdoll } from '../combat/ragdoll'
import { hurtPlayer } from '../combat/combat'
import { FIGHT_IDLE } from '../people/stance'

const spot = new Vector3()
/** How long rolling off a high jump takes. */
export const ROLL_TIME = 0.8

/** Clip lengths (Quaternius UAL) squeezed into one punch. */
const JAB_RATE = 0.83 / MOVES.jab.time
const CROSS_RATE = 1.0 / MOVES.cross.time

/** Size of the figures, and how far they stand above the root of the avatar. */
const SIZE = 0.91
const LIFT = 0.05
/** How much higher somebody swims on the surface than they float upright. */
const PRONE = 0.44
/** Shortest and longest time on the ground after coming off a motorbike. */
const DOWN_MIN = 1.3
const DOWN_MAX = 3.4
/** Hanging in the harness: how far the seated figure is raised, and the height it swings about. */
const HUNG = 0.4
const PIVOT = 1.3
const brakes = { armL: new Vector3(), armR: new Vector3() }

export function Avatar({ parts, locomotion }: { parts: AvatarParts; locomotion: RefObject<LocomotionState> }) {
  const human = useHero()
  const lastPunch = useRef(0)
  const last = useRef({ shot: 0, reload: 0, recoil: 9, pitch: 0, prone: 0, hung: 0 })
  const balance = useRef({ facing: 0, speed: 0, bank: 0, lean: 0 })
  const { world, rapier } = useRapier()
  const tumble = useRef<{ body: Ragdoll | null; t: number }>({ body: null, t: 0 })
  useEffect(() => {
    const state = tumble.current
    return () => {
      state.body?.dispose()
      state.body = null
      combat.player.fall = null
    }
  }, [human])
  const shade = useRef<Group>(null)
  useFrame((_, dt) => {
    if (shade.current) shade.current.visible = !(fly.on && fly.glide.phase === 'air')
    const p = combat.player
    const b = balance.current
    const stepTime = Math.max(dt, .001)
    const change = p.facing - b.facing
    const paceNow = locomotion.current.speed
    const lateral = Math.atan2(Math.sin(change), Math.cos(change)) * paceNow / stepTime
    const acceleration = (paceNow - b.speed) / stepTime
    const response = 1 - Math.exp(-9 * dt)
    b.bank += (Math.max(-.22, Math.min(.22, -lateral * .017)) - b.bank) * response
    b.lean += (Math.max(-.09, Math.min(.16, acceleration * .008)) - b.lean) * response
    b.facing = p.facing
    b.speed = paceNow
    const f = p.fall
    const T = tumble.current
    const settle = (): void => {
      T.body?.dispose()
      T.body = null
      T.t = 0
      human.model.position.set(0, LIFT, 0)
      human.model.rotation.set(0, 0, 0)
      human.model.scale.setScalar(SIZE)
    }
    human.aim(0, 0)
    if (f) {
      human.wield(false)
      T.t += dt
      if (!f.stand && !T.body) {
        // Off the motorbike: the avatar takes over from the figure riding it, exactly as it was.
        T.t = 0
        if (f.from) human.mimic(f.from)
        if (f.shift && human.model.parent) {
          // Clear of the car they jumped out of.
          const at = human.model.getWorldPosition(spot)
          human.model.position.copy(human.model.parent.worldToLocal(at.set(at.x + f.shift.x, at.y + 0.1, at.z + f.shift.z)))
        }
        T.body = createRagdoll(world, rapier, human.model, { x: f.vx, y: f.vy, z: f.vz }, { x: f.vz * 0.35, y: (Math.random() - 0.5) * 2, z: -f.vx * 0.35 })
        if (f.harm > 0) hurtPlayer(f.harm)
      }
      if (!f.stand) {
        // The body of the player controller stays where it was until the figure knows where it will stand.
        T.body?.update(dt)
        const hips = T.body?.hips()
        const water = hips ? waterAt(hips.x, hips.z) : null
        if (hips && water && water.depth > START && hips.y < water.surface - 0.1 && T.t > 0.05) {
          // Thrown into the water: from here on they swim.
          human.straighten()
          settle()
          p.fall = null
          drive.exitTo = { x: hips.x, y: hips.y - 0.9, z: hips.z }
          splash(hips.x, hips.z, water.surface, 0.7)
          sfx.splash(0.7)
          return
        }
        if (T.body) playerRig.position.copy(T.body.hips()).setY(Math.max(0, T.body.hips().y - 0.5))
        if (p.downT >= 0 || T.t < DOWN_MIN || (T.t < DOWN_MAX && T.body?.settled() === false)) return
        f.stand = human.lying()
        return
      }
      if (T.body) {
        // The body has moved there: from here on the figure is animated again.
        T.body.update(dt)
        human.rise()
        settle()
      }
      human.rising(dt)
      if (T.t > RISE_TIME) p.fall = null
      return
    }
    if (T.body) {
      // Woke up somewhere else.
      human.straighten()
      settle()
    }
    if (swim.on && boarding.phase === 'none') {
      human.wield(false)
      const pace = locomotion.current.speed
      const moving = pace > 0.5 || swim.deep > FLOAT + 0.4
      // The stroke lies half a metre under where a standing head is: at the surface the back has to show.
      const up = pace > 0.5 && swim.deep < FLOAT + 0.35 ? PRONE : 0
      last.current.prone += (up - last.current.prone) * (1 - Math.exp(-5 * dt))
      human.model.position.y = LIFT + last.current.prone
      human.animate(moving ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop', dt, moving ? 0.75 + pace * 0.14 : 1)
      return
    }
    if (last.current.prone) {
      last.current.prone = 0
      human.model.position.y = LIFT
    }
    if (fly.on && human.model.parent) {
      const g = fly.glide
      const root = human.model.parent
      fly.mount = root
      const l = last.current
      const air = g.phase === 'air'
      l.hung += ((air ? 1 : 0) - l.hung) * (1 - Math.exp(-4 * dt))
      // Pilot and wing lean as one, about the shoulders.
      const roll = -g.bank
      human.model.rotation.set(-g.swing, 0, roll)
      human.model.position.set(PIVOT * Math.sin(roll), LIFT + HUNG * l.hung + PIVOT * (1 - Math.cos(roll)), -PIVOT * Math.sin(-g.swing))
      human.wield(false)
      if (g.inflate > 0.15 || g.power > 0.2) {
        root.updateWorldMatrix(true, false)
        for (const [name, side] of [['armL', 1], ['armR', -1]] as const) {
          // The brakes hang from the risers; a turn pulls one of them.
          const pull = Math.min(1, g.brake + Math.max(0, side * g.bank) * 1.1)
          const y = 1.86 - 0.62 * pull
          spot.set(side * 0.3 + (y - PIVOT) * Math.sin(-roll), y, 0.12 + 0.12 * pull)
          human.hold(name, brakes[name].copy(root.localToWorld(spot)), Math.min(1, g.inflate * 1.4))
        }
      }
      const pace = g.v
      const gait = air ? 'Sitting_Idle_Loop' : pace < 0.3 ? 'Idle_Loop' : pace < 2.4 ? 'Walk_Loop' : 'Jog_Fwd_Loop'
      human.animate(gait, dt, gaitRate(gait, pace, SIZE))
      return
    }
    if (last.current.hung) {
      last.current.hung = 0
      human.model.rotation.set(0, 0, 0)
      human.model.position.set(0, LIFT, 0)
    }
    const tool = tools.held
    const spray = isSpray(tool)
    const pointing = gun.drawn || (spray && gun.aiming)
    if (boardingBusy() || p.climb || p.downT >= 0) human.wield(false)
    else human.carry(tool === 'hands' ? null : spray ? 'can' : tool, spray ? paintOf(tool, coloursOf(useCast.getState().id, false)!)[1] : undefined)
    if (boardingBusy() && boarding.clip) {
      human.aim(0, boarding.lean)
      applyHolds(human, boarding.holds)
      human.animate(boarding.clip, dt, boarding.clipRate, boarding.restart)
      boarding.restart = false
      return
    }
    if (p.climb) {
      // Hands on the edge until the hips are over it.
      const c = p.climb
      const grip = 1 - Math.max(0, (c.k - 0.62) / 0.2)
      for (const [name, side] of [['armL', 1], ['armR', -1]] as const) {
        brakes[name].set(c.x + Math.cos(c.yaw) * 0.22 * side + Math.sin(c.yaw) * 0.06, c.y + 0.03, c.z - Math.sin(c.yaw) * 0.22 * side + Math.cos(c.yaw) * 0.06)
        human.hold(name, brakes[name], Math.max(0, Math.min(1, grip)))
      }
      human.aim(0, 0.35 * Math.sin(Math.PI * c.k))
      human.animate(c.k < 0.5 ? 'Jump_Loop' : 'Crouch_Idle_Loop', dt)
      return
    }
    if (p.downT >= 0) {
      human.animate('Death01', dt)
      return
    }
    if (p.punchT >= 0) {
      const restart = p.punchId !== lastPunch.current
      lastPunch.current = p.punchId
      // A good blow hangs in the air for an instant.
      const step = combat.freeze > 0 ? dt * 0.1 : dt
      const move = p.move ?? 'jab'
      if (move === 'kick' || move === 'flying') {
        kickPose(human, human.model, p.punchT, MOVES[move])
        human.animate(move === 'flying' ? 'Jump_Loop' : FIGHT_IDLE, step)
      } else if (isCut(move)) human.animate('Punch_Cross', step, 1 / MOVES[move].time, restart)
      else human.animate(move === 'cross' ? 'Punch_Cross' : 'Punch_Jab', step, move === 'cross' ? CROSS_RATE : JAB_RATE, restart)
      return
    }
    if (p.rollT < ROLL_TIME) {
      human.animate('Roll', dt, 1.35, p.rollT === 0)
      return
    }
    if (p.hurtT < 0.3) {
      human.animate('Hit_Chest', dt)
      return
    }
    const { air, speed } = locomotion.current
    if (!pointing) {
      if (p.jumpT < 0.22 && speed < 6) {
        human.animate('Jump_Start', dt, 2.4, p.jumpT === 0)
        return
      }
      if (p.landT < 0.32 && speed < 1.5) {
        human.animate('Jump_Land', dt, 1.7, p.landT === 0)
        return
      }
      guardPose(human, human.model, p.stance)
    }
    const name =
      air > 0.45
        ? 'Jump_Loop'
        : speed < 0.12
          ? pointing || p.stance > 0.15
            ? FIGHT_IDLE
            : 'Idle_Loop'
          : speed < 2.1
            ? 'Walk_Loop'
            : speed < 5
              ? 'Jog_Fwd_Loop'
              : 'Sprint_Loop'
    if (!pointing) {
      const contact = 1 - air
      human.aim(0, b.lean * contact + locomotion.current.landing * .14, b.bank * contact)
      human.animate(name, dt, gaitRate(name, speed, SIZE) * (p.backwards ? -1 : 1))
      return
    }
    // Legs walk, arms hold the revolver.
    const l = last.current
    const fired = gun.shotId !== l.shot
    const loading = gun.reloadId !== l.reload
    l.shot = gun.shotId
    l.reload = gun.reloadId
    l.recoil = fired ? 0 : l.recoil + dt
    const upper: UpperBody =
      gun.reloadT >= 0
        ? { name: 'Pistol_Reload', restart: loading }
        : l.recoil < 0.32
          ? { name: 'Pistol_Shoot', rate: 1.6, restart: fired }
          : { name: gun.aiming ? 'Pistol_Aim_Neutral' : 'Pistol_Idle_Loop' }
    l.pitch += ((gun.aiming ? gun.pitch : 0) - l.pitch) * (1 - Math.exp(-16 * dt))
    human.aim(-gun.legs, l.pitch)
    human.animate(name, dt, gaitRate(name, speed, SIZE) * (gun.aiming && gun.back ? -1 : 1), false, upper)
    if (spray) human.nozzle(tools.nozzle)
    else human.muzzle(gun.muzzle)
  })
  return (
    <group ref={parts.root}>
      <group ref={shade}>
        <GroundShade width={1.25} length={0.87} height={0.071} />
      </group>
      <primitive object={human.model} scale={SIZE} position-y={LIFT} />
    </group>
  )
}
