import { useFrame } from '@react-three/fiber'
import type { RefObject } from 'react'
import { GroundShade } from '../StreetKit'
import type { AvatarParts } from './avatarParts'
import type { LocomotionState } from './locomotion'
import { useHumans } from './humans'

export function Avatar({ parts, locomotion }: { parts: AvatarParts; locomotion: RefObject<LocomotionState> }) {
  const human = useHumans(1)[0]!
  useFrame((_, dt) => {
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
