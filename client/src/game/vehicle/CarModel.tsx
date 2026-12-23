import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Object3D, type SpotLight } from 'three'
import { GroundShade, StreetGeometry, StreetPart } from '../StreetKit'
import { nightUniform } from '../timeOfDay'
import type { CarParts, Ref } from './carParts'

/** A shared beam for the two headlamps on the player's car. */
function Headlights() {
  const light = useRef<SpotLight>(null)
  const target = useMemo(() => new Object3D(), [])
  useFrame(() => {
    if (light.current) light.current.intensity = 155 * nightUniform.value ** 2
  })
  return (
    <>
      <primitive object={target} position={[0, 0, 10]} />
      <spotLight ref={light} target={target} position={[0, 0.64, 2.14]} color="#ffe8b7" distance={23} angle={0.48} penumbra={0.76} />
    </>
  )
}

const WHEEL_R = 0.32
const AXLE_FRONT = 1.35
const AXLE_REAR = -1.3
const TRACK = 0.88

function Wheel({ spin }: { spin: Ref }) {
  return (
    <group ref={spin}><StreetPart name="Alloy" metalness={0.36} roughness={0.42} /></group>
  )
}

/** Compact hatchback in a configurable paint. Origin at ground level under the car's centre, nose toward +z. */
export function CarModel({ parts, paint, headlights = false }: { parts: CarParts; paint: string; headlights?: boolean }) {
  const [fl, fr, rl, rr] = parts.spin
  return (
    <group>
      {headlights && <Headlights />}
      <GroundShade width={3.4} length={6.1} height={0.034} />
      <group ref={parts.body}>
        <mesh castShadow receiveShadow>
          <StreetGeometry name="Litoral" />
          <meshPhysicalMaterial color={paint} metalness={0.48} roughness={0.24} clearcoat={1} clearcoatRoughness={0.12} side={2} />
        </mesh>
        <mesh castShadow>
          <StreetGeometry name="Glazing" />
          <meshPhysicalMaterial color="#142a38" metalness={0.38} roughness={0.1} clearcoat={1} />
        </mesh>
        <StreetPart name="Trim" metalness={0.38} roughness={0.4} />
        <mesh>
          <StreetGeometry name="Front" />
          <meshStandardMaterial emissive="#ffedc5" emissiveIntensity={2.3} />
        </mesh>
        <mesh>
          <StreetGeometry name="Rear" />
          <meshStandardMaterial color="#85141b" emissive="#ff1522" emissiveIntensity={1.8} />
        </mesh>
      </group>
      <group ref={parts.steerFL} position={[TRACK, WHEEL_R, AXLE_FRONT]}>
        <Wheel spin={fl} />
      </group>
      <group ref={parts.steerFR} position={[-TRACK, WHEEL_R, AXLE_FRONT]}>
        <Wheel spin={fr} />
      </group>
      <group position={[TRACK, WHEEL_R, AXLE_REAR]}>
        <Wheel spin={rl} />
      </group>
      <group position={[-TRACK, WHEEL_R, AXLE_REAR]}>
        <Wheel spin={rr} />
      </group>
    </group>
  )
}
