import { GroundShade, StreetPart } from '../StreetKit'
import { HIP_HEIGHT, type AvatarParts } from './avatarParts'

/** Mesh origins match the existing locomotion pivots. */
export function Avatar({ parts }: { parts: AvatarParts }) {
  return (
    <group ref={parts.root} scale={0.88}>
      <GroundShade width={1.25} length={0.87} height={0.071} />
      <group ref={parts.body} position={[0, HIP_HEIGHT, 0]}>
        <group position={[0, -HIP_HEIGHT, 0]}>
          <group position={[0, 0.93, 0]}><StreetPart name="Hip" /></group>
          {([-1, 1] as const).map((side) => (
            <group key={side} ref={side < 0 ? parts.leftLeg : parts.rightLeg} position={[side * 0.109, 0.9, 0]}>
              <StreetPart name="Thigh" />
              <group ref={side < 0 ? parts.leftShin : parts.rightShin} position={[0, -0.52, 0]}>
                <StreetPart name="Boot" />
              </group>
            </group>
          ))}
          <group ref={parts.torso} position={[0, 0.98, 0]}>
            <StreetPart name="Kit" />
            {([-1, 1] as const).map((side) => (
              <group key={side} ref={side < 0 ? parts.leftArm : parts.rightArm} position={[side * 0.25, 0.52, 0]}>
                <StreetPart name={side < 0 ? 'LeftSleeve' : 'RightSleeve'} />
                <group ref={side < 0 ? parts.leftForearm : parts.rightForearm} position={[0, -0.28, 0]}>
                  <StreetPart name="Hand" />
                </group>
              </group>
            ))}
            <group ref={parts.head} position={[0, 0.62, 0]}>
              <StreetPart name="Face" roughness={0.64} />
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
