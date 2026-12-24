import { useFrame } from '@react-three/fiber'
import { useRef, type RefObject } from 'react'
import { GroundShade } from '../StreetKit'
import { combat, PUNCH_TIME } from '../combat/combat'
import type { AvatarParts } from './avatarParts'
import type { LocomotionState } from './locomotion'
import { useHumans } from './humans'
import { boarding, boardingBusy } from '../vehicle/fleet'

/** Clip lengths (Quaternius UAL) squeezed into one punch. */
const JAB_RATE = 0.83 / PUNCH_TIME
const CROSS_RATE = 1.0 / PUNCH_TIME

export function Avatar({ parts, locomotion }: { parts: AvatarParts; locomotion: RefObject<LocomotionState> }) {
  const human = useHumans(1)[0]!
  const lastPunch = useRef(0)
  useFrame((_, dt) => {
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
    human.animate(name, dt)
  })
  return (
    <group ref={parts.root}>
      <GroundShade width={1.25} length={0.87} height={0.071} />
      <primitive object={human.model} scale={0.91} position-y={0.05} />
    </group>
  )
}
