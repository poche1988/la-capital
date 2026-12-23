import { useMemo } from 'react'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { HIP_HEIGHT, type AvatarParts } from './avatarParts'

interface AvatarProps {
  readonly parts: AvatarParts
  readonly shirtColor?: string
  readonly stripeColor?: string
}

const SKIN = '#d9a77f'
const SHORTS = '#17171b'
const HAIR = '#2a1d15'

/** Half-and-half club jersey cloth (one half shirt colour, the other the second colour), with a light weave so it reads as fabric rather than flat colour. */
function makeJerseyTexture(shirt: string, stripe: string): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = shirt
    ctx.fillRect(0, 0, size / 2, size)
    ctx.fillStyle = stripe
    ctx.fillRect(size / 2, 0, size / 2, size)
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'
      ctx.fillRect(0, y, size, 1)
    }
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.offset.x = 0.25 // put the half-and-half seam down the front centre of the capsule
  return tex
}

/**
 * Stylised, more natural character: capsule limbs, neck, face, hair, kit with club stripes and boots.
 * Origin is at the feet; height is about 1.7 m. Joints (hips, knees, shoulders, elbows, torso, head) are driven by `applyPose`.
 */
export function Avatar({ parts, shirtColor = '#c0392b', stripeColor = '#1c1c1c' }: AvatarProps) {
  const jersey = useMemo(() => makeJerseyTexture(shirtColor, stripeColor), [shirtColor, stripeColor])
  const cloth = { map: jersey, roughness: 0.85, metalness: 0 } as const

  const skin = <meshStandardMaterial color={SKIN} roughness={0.7} />
  return (
    <group ref={parts.root} scale={0.88}>
      {/* The body pivots at the hips: lean, bob and sway. Content below is authored with the feet at y=0. */}
      <group ref={parts.body} position={[0, HIP_HEIGHT, 0]}>
        <group position={[0, -HIP_HEIGHT, 0]}>
          {/* legs: thigh (shorts + bare) with a knee joint, shin (striped sock + boot) */}
          {([-1, 1] as const).map((side) => (
            <group key={side} ref={side < 0 ? parts.leftLeg : parts.rightLeg} position={[side * 0.13, 0.9, 0]}>
              <mesh position={[0, -0.14, 0]} castShadow>
                <capsuleGeometry args={[0.105, 0.2, 4, 10]} />
                <meshStandardMaterial color={SHORTS} roughness={0.8} />
              </mesh>
              <mesh position={[0, -0.4, 0]} castShadow>
                <capsuleGeometry args={[0.078, 0.3, 4, 10]} />
                {skin}
              </mesh>
              <group ref={side < 0 ? parts.leftShin : parts.rightShin} position={[0, -0.52, 0]}>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <capsuleGeometry args={[0.07, 0.2, 4, 10]} />
                  <meshStandardMaterial {...cloth} />
                </mesh>
                <mesh position={[0, -0.3, 0.05]} castShadow>
                  <boxGeometry args={[0.13, 0.1, 0.27]} />
                  <meshStandardMaterial color="#101010" roughness={0.6} />
                </mesh>
              </group>
            </group>
          ))}

          <mesh position={[0, 0.98, 0]} castShadow>
            <capsuleGeometry args={[0.18, 0.08, 4, 12]} />
            <meshStandardMaterial color={SHORTS} roughness={0.8} />
          </mesh>

          {/* torso twists; arms and head hang from it */}
          <group ref={parts.torso} position={[0, 0.98, 0]}>
            <group position={[0, -0.98, 0]}>
              <mesh position={[0, 1.25, 0]} scale={[1, 1, 0.68]} castShadow>
                <capsuleGeometry args={[0.2, 0.3, 6, 14]} />
                <meshStandardMaterial {...cloth} />
              </mesh>

              {([-1, 1] as const).map((side) => (
                <group key={side} ref={side < 0 ? parts.leftArm : parts.rightArm} position={[side * 0.3, 1.5, 0]}>
                  <mesh position={[0, -0.12, 0]} castShadow>
                    <capsuleGeometry args={[0.07, 0.16, 4, 10]} />
                    <meshStandardMaterial color={side < 0 ? shirtColor : stripeColor} roughness={0.85} />
                  </mesh>
                  <mesh position={[0, -0.255, 0]}>
                    <cylinderGeometry args={[0.062, 0.062, 0.03, 10]} />
                    <meshStandardMaterial color={stripeColor} roughness={0.85} />
                  </mesh>
                  <group ref={side < 0 ? parts.leftForearm : parts.rightForearm} position={[0, -0.28, 0]}>
                    <mesh position={[0, -0.12, 0]} castShadow>
                      <capsuleGeometry args={[0.055, 0.22, 4, 10]} />
                      {skin}
                    </mesh>
                    <mesh position={[0, -0.34, 0]} castShadow>
                      <sphereGeometry args={[0.06, 10, 8]} />
                      {skin}
                    </mesh>
                  </group>
                </group>
              ))}

              <mesh position={[0, 1.55, 0]} castShadow>
                <cylinderGeometry args={[0.06, 0.07, 0.1, 10]} />
                {skin}
              </mesh>
              <group ref={parts.head} position={[0, 1.6, 0]}>
                <group position={[0, -1.6, 0]}>
                  <mesh position={[0, 1.7, 0]} scale={[0.9, 1.05, 1]} castShadow>
                    <sphereGeometry args={[0.15, 18, 14]} />
                    <meshStandardMaterial color={SKIN} roughness={0.65} />
                  </mesh>
                  <mesh position={[0, 1.76, -0.02]} scale={[1, 0.85, 1.02]} castShadow>
                    <sphereGeometry args={[0.16, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                    <meshStandardMaterial color={HAIR} roughness={0.9} />
                  </mesh>
                  {([-1, 1] as const).map((side) => (
                    <mesh key={side} position={[side * 0.055, 1.71, 0.135]}>
                      <sphereGeometry args={[0.02, 8, 6]} />
                      <meshStandardMaterial color="#14110f" roughness={0.3} />
                    </mesh>
                  ))}
                  <mesh position={[0, 1.67, 0.15]}>
                    <sphereGeometry args={[0.025, 8, 6]} />
                    {skin}
                  </mesh>
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}
