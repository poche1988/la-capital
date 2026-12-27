import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useRef, type RefObject } from 'react'
import { GroundShade } from '../StreetKit'
import { combat, PUNCH_TIME } from '../combat/combat'
import { playerRig } from './rig'
import type { AvatarParts } from './avatarParts'
import type { LocomotionState } from './locomotion'
import { RISE_TIME, useHero, type UpperBody } from './humans'
import { gun } from '../combat/gun'
import { applyHolds, boarding, boardingBusy } from '../vehicle/fleet'
import { createRagdoll, type Ragdoll } from '../combat/ragdoll'
import { hurtPlayer } from '../combat/combat'

/** Clip lengths (Quaternius UAL) squeezed into one punch. */
const JAB_RATE = 0.83 / PUNCH_TIME
const CROSS_RATE = 1.0 / PUNCH_TIME

/** Size of the figures, and how far they stand above the root of the avatar. */
const SIZE = 0.91
const LIFT = 0.05
/** Shortest and longest time on the ground after coming off a motorbike. */
const DOWN_MIN = 1.3
const DOWN_MAX = 3.4

export function Avatar({ parts, locomotion }: { parts: AvatarParts; locomotion: RefObject<LocomotionState> }) {
  const human = useHero()
  const lastPunch = useRef(0)
  const last = useRef({ shot: 0, reload: 0, recoil: 9, pitch: 0 })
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
  useFrame((_, dt) => {
    const p = combat.player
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
        T.body = createRagdoll(world, rapier, human.model, { x: f.vx, y: f.vy, z: f.vz }, { x: f.vz * 0.35, y: (Math.random() - 0.5) * 2, z: -f.vx * 0.35 })
        if (f.harm > 0) hurtPlayer(f.harm)
      }
      if (!f.stand) {
        // The body of the player controller stays where it was until the figure knows where it will stand.
        T.body?.update()
        if (T.body) playerRig.position.copy(T.body.hips()).setY(Math.max(0, T.body.hips().y - 0.5))
        if (p.downT >= 0 || T.t < DOWN_MIN || (T.t < DOWN_MAX && T.body?.settled() === false)) return
        f.stand = human.lying()
        return
      }
      if (T.body) {
        // The body has moved there: from here on the figure is animated again.
        T.body.update()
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
    human.wield(gun.drawn)
    if (boardingBusy() && boarding.clip) {
      human.aim(0, boarding.lean)
      applyHolds(human, boarding.holds)
      human.animate(boarding.clip, dt, boarding.clipRate, boarding.restart)
      boarding.restart = false
      return
    }
    if (p.downT >= 0) {
      human.animate('Death01', dt)
      return
    }
    if (p.punchT >= 0) {
      const restart = p.punchId !== lastPunch.current
      lastPunch.current = p.punchId
      human.animate(p.punchSide ? 'Punch_Cross' : 'Punch_Jab', dt, p.punchSide ? CROSS_RATE : JAB_RATE, restart)
      return
    }
    if (p.hurtT < 0.3) {
      human.animate('Hit_Chest', dt)
      return
    }
    const { air, speed } = locomotion.current
    const name =
      air > 0.45
        ? 'Jump_Loop'
        : speed < 0.12
          ? 'Idle_Loop'
          : speed < 2.1
            ? 'Walk_Loop'
            : speed < 5
              ? 'Jog_Fwd_Loop'
              : 'Sprint_Loop'
    if (!gun.drawn) {
      human.animate(name, dt)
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
    human.animate(name, dt, gun.aiming && gun.back ? -1 : 1, false, upper)
    human.muzzle(gun.muzzle)
  })
  return (
    <group ref={parts.root}>
      <GroundShade width={1.25} length={0.87} height={0.071} />
      <primitive object={human.model} scale={SIZE} position-y={LIFT} />
    </group>
  )
}
