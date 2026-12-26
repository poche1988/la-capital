import { useFrame } from '@react-three/fiber'
import { useRef, type RefObject } from 'react'
import { GroundShade } from '../StreetKit'
import { combat, PUNCH_TIME } from '../combat/combat'
import type { AvatarParts } from './avatarParts'
import type { LocomotionState } from './locomotion'
import { useHero, type UpperBody } from './humans'
import { gun } from '../combat/gun'
import { boarding, boardingBusy } from '../vehicle/fleet'

/** Clip lengths (Quaternius UAL) squeezed into one punch. */
const JAB_RATE = 0.83 / PUNCH_TIME
const CROSS_RATE = 1.0 / PUNCH_TIME

export function Avatar({ parts, locomotion }: { parts: AvatarParts; locomotion: RefObject<LocomotionState> }) {
  const human = useHero()
  const lastPunch = useRef(0)
  const last = useRef({ shot: 0, reload: 0, recoil: 9, pitch: 0 })
  useFrame((_, dt) => {
    human.wield(gun.drawn)
    human.aim(0, 0)
    if (boardingBusy() && boarding.clip) {
      human.animate(boarding.clip, dt, boarding.clipRate, boarding.restart)
      boarding.restart = false
      return
    }
    const p = combat.player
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
      <primitive object={human.model} scale={0.91} position-y={0.05} />
    </group>
  )
}
