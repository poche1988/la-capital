import { useMemo, useRef, type RefObject } from 'react'
import { ExtrudeGeometry, Shape, type BufferGeometry, type Group } from 'three'
import type { CarState } from './dynamics'

type Ref = RefObject<Group | null>

export interface CarParts {
  /** Sprung body: pitch and roll from the suspension. */
  readonly body: Ref
  readonly steerFL: Ref
  readonly steerFR: Ref
  readonly spin: readonly [Ref, Ref, Ref, Ref]
}

export function useCarParts(): CarParts {
  return {
    body: useRef<Group>(null),
    steerFL: useRef<Group>(null),
    steerFR: useRef<Group>(null),
    spin: [useRef<Group>(null), useRef<Group>(null), useRef<Group>(null), useRef<Group>(null)],
  }
}

/** Writes steering, wheel rotation and suspension motion onto the model. */
export function applyCar(parts: CarParts, s: Pick<CarState, 'steer' | 'wheelSpin' | 'pitch' | 'roll'>): void {
  if (parts.body.current) {
    parts.body.current.rotation.x = s.pitch
    parts.body.current.rotation.z = s.roll
  }
  if (parts.steerFL.current) parts.steerFL.current.rotation.y = s.steer
  if (parts.steerFR.current) parts.steerFR.current.rotation.y = s.steer
  for (const w of parts.spin) if (w.current) w.current.rotation.x = s.wheelSpin
}

interface Shell {
  readonly lower: BufferGeometry
  readonly cabin: BufferGeometry
  readonly roof: BufferGeometry
}

/** Side profile (z forward, y up) extruded across the width with a soft bevel, so the body has a hood, trunk and tapered glasshouse. */
function extrudeProfile(points: readonly (readonly [number, number])[], width: number, bevel: number): BufferGeometry {
  const shape = new Shape()
  points.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)))
  shape.closePath()
  const g = new ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 })
  g.translate(0, 0, -(width - bevel * 2) / 2)
  g.rotateY(-Math.PI / 2) // shape x -> world z, extrusion -> world x
  g.computeVertexNormals()
  return g
}

function carShell(): Shell {
  return {
    lower: extrudeProfile(
      [[-2.0, 0.32], [-2.04, 0.62], [-1.98, 0.92], [-1.1, 0.96], [0.2, 0.98], [1.35, 0.9], [1.95, 0.72], [2.03, 0.5], [1.98, 0.32]],
      1.76,
      0.08,
    ),
    cabin: extrudeProfile([[-1.22, 0.95], [-0.88, 1.4], [0.5, 1.4], [1.12, 0.95]], 1.5, 0.05),
    roof: extrudeProfile([[-0.92, 1.4], [-0.9, 1.46], [0.52, 1.46], [0.54, 1.4]], 1.46, 0.03),
  }
}

const WHEEL_R = 0.32
const AXLE_FRONT = 1.35
const AXLE_REAR = -1.3
const TRACK = 0.88

function Wheel({ spin }: { spin: Ref }) {
  return (
    <group ref={spin}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.24, 18]} />
        <meshStandardMaterial color="#141414" roughness={0.9} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.19, 0.19, 0.26, 12]} />
        <meshStandardMaterial color="#9aa0a6" roughness={0.35} metalness={0.7} />
      </mesh>
      {/* a spoke so the rotation is visible */}
      <mesh>
        <boxGeometry args={[0.27, 0.06, 0.36]} />
        <meshStandardMaterial color="#5d6166" roughness={0.4} metalness={0.6} />
      </mesh>
    </group>
  )
}

/** Compact hatchback in a configurable paint. Origin at ground level under the car's centre, nose toward +z. */
export function CarModel({ parts, paint }: { parts: CarParts; paint: string }) {
  const [fl, fr, rl, rr] = parts.spin
  const shell = useMemo(carShell, [])
  return (
    <group>
      <group ref={parts.body}>
        <mesh geometry={shell.lower} castShadow receiveShadow>
          <meshPhysicalMaterial color={paint} roughness={0.3} metalness={0.5} clearcoat={0.8} clearcoatRoughness={0.15} />
        </mesh>
        <mesh geometry={shell.cabin} castShadow>
          <meshPhysicalMaterial color="#10171c" roughness={0.05} metalness={0.9} clearcoat={1} />
        </mesh>
        <mesh geometry={shell.roof} castShadow>
          <meshPhysicalMaterial color={paint} roughness={0.3} metalness={0.5} clearcoat={0.8} clearcoatRoughness={0.15} />
        </mesh>
        {/* bumpers and under-body */}
        <mesh position={[0, 0.36, 2.04]}>
          <boxGeometry args={[1.74, 0.2, 0.1]} />
          <meshStandardMaterial color="#202224" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.36, -2.04]}>
          <boxGeometry args={[1.74, 0.2, 0.1]} />
          <meshStandardMaterial color="#202224" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.27, 0]}>
          <boxGeometry args={[1.6, 0.1, 3.9]} />
          <meshStandardMaterial color="#0c0c0d" roughness={0.9} />
        </mesh>
        {/* grille and plates */}
        <mesh position={[0, 0.55, 2.06]}>
          <boxGeometry args={[0.7, 0.14, 0.03]} />
          <meshStandardMaterial color="#15171a" roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.42, 2.1]}>
          <boxGeometry args={[0.5, 0.12, 0.02]} />
          <meshStandardMaterial color="#e8e8e2" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.62, -2.08]}>
          <boxGeometry args={[0.5, 0.12, 0.02]} />
          <meshStandardMaterial color="#e8e8e2" roughness={0.5} />
        </mesh>
        {([-1, 1] as const).map((x) => (
          <group key={x}>
            <mesh position={[x * 0.62, 0.7, 2.0]}>
              <boxGeometry args={[0.34, 0.13, 0.12]} />
              <meshStandardMaterial color="#fff6d6" emissive="#ffe9a0" emissiveIntensity={0.7} roughness={0.1} />
            </mesh>
            <mesh position={[x * 0.64, 0.74, -2.02]}>
              <boxGeometry args={[0.32, 0.12, 0.1]} />
              <meshStandardMaterial color="#b3141c" emissive="#7a0c12" emissiveIntensity={0.6} roughness={0.2} />
            </mesh>
            <mesh position={[x * 0.95, 1.05, 0.85]} rotation={[0, 0, x * 0.2]}>
              <boxGeometry args={[0.16, 0.12, 0.2]} />
              <meshStandardMaterial color={paint} roughness={0.3} metalness={0.5} />
            </mesh>
            {/* wheel arches */}
            {[AXLE_FRONT, AXLE_REAR].map((z) => (
              <mesh key={z} position={[x * 0.84, WHEEL_R + 0.02, z]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[WHEEL_R + 0.1, WHEEL_R + 0.1, 0.12, 20]} />
                <meshStandardMaterial color="#050505" roughness={1} />
              </mesh>
            ))}
          </group>
        ))}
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

/** The bottom sits 3 cm below the wheel soles. With Rapier's 2 cm skin the wheels rest at asphalt height. */
export const CAR_COLLIDER = { halfExtents: [0.9, 0.6, 2.1] as const, centreY: 0.57 }
