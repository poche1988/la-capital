import { bodyPanels } from './damage'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MeshStandardMaterial, type Group } from 'three'
import { GroundShade, StreetGeometry, StreetPart } from '../StreetKit'
import { nightUniform } from '../timeOfDay'
import { useHumans } from '../player/humans'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { bodies } from './bodies'
import type { CarParts, Ref } from './carParts'
import type { LiveVehicle } from './fleet'
import type { VehicleSpec } from './kinds'

const GLASS = { color: '#14262f', metalness: 0.35, roughness: 0.06, transparent: true, opacity: 0.72, depthWrite: false } as const

function Wheel({ spin, scale }: { spin: Ref; scale: number }) {
  return (
    <group ref={spin} scale={[scale * (scale > 1.1 ? 1.35 : 1), scale, scale]}>
      <StreetPart name="Alloy" metalness={0.36} roughness={0.42} />
    </group>
  )
}

function Paint({ paint }: { paint: string }) {
  const finish = parseInt(paint.slice(1),16) % 3
  return <meshPhysicalMaterial color={paint} metalness={finish === 0 ? .26 : .58} roughness={.2 + finish*.08} clearcoat={1} clearcoatRoughness={0.14} side={2} />
}

function LitoralBody({ paint }: { paint: string }) {
  return (
    <>
      <mesh castShadow receiveShadow>
        <StreetGeometry name="Litoral" />
        <Paint paint={paint} />
      </mesh>
      <mesh>
        <StreetGeometry name="Glazing" />
        <meshPhysicalMaterial {...GLASS} />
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
    </>
  )
}

function BuiltBody({ which, paint }: { which: 'jeep' | 'pickup'; paint: string }) {
  const b = bodies()[which]
  return (
    <>
      <mesh geometry={b.paint} castShadow receiveShadow>
        <Paint paint={paint} />
      </mesh>
      <mesh geometry={b.glass}>
        <meshPhysicalMaterial {...GLASS} />
      </mesh>
      <mesh geometry={b.trim} castShadow>
        <meshStandardMaterial color="#1d1e21" roughness={0.7} metalness={0.2} />
      </mesh>
      <mesh geometry={b.front}>
        <meshStandardMaterial emissive="#ffedc5" emissiveIntensity={2.3} />
      </mesh>
      <mesh geometry={b.rear}>
        <meshStandardMaterial color="#85141b" emissive="#ff1522" emissiveIntensity={1.8} />
      </mesh>
    </>
  )
}

/** Seats and dashboard, so the cabin reads as a cabin through the tinted glass. */
function Cabin({ spec }: { spec: VehicleSpec }) {
  const d = spec.door
  const floor = d.bottom + 0.05
  return (
    <mesh position={[0, floor + 0.25, d.front - d.length * 0.55]}>
      <boxGeometry args={[d.side * 1.7, 0.5, d.length * 1.1]} />
      <meshStandardMaterial color="#2a2624" roughness={0.9} />
    </mesh>
  )
}

/** The driver's door: hidden while shut (the body already shows it), swings out from its front hinge when used. */
function Door({ spec, paint, live }: { spec: VehicleSpec; paint: string; live: LiveVehicle | null }) {
  const hinge = useRef<Group>(null)
  const d = spec.door
  const belt = d.bottom + (d.top - d.bottom) * 0.55
  useFrame(() => {
    const g = hinge.current
    if (!g || !live) return
    g.visible = live.door > 0.02
    g.rotation.y = -live.door * 1.15
  })
  return (
    <group ref={hinge} position={[d.side, 0, d.front]} visible={false}>
      <mesh position={[0, (d.bottom + belt) / 2, -d.length / 2]} castShadow>
        <boxGeometry args={[0.07, belt - d.bottom, d.length]} />
        <Paint paint={paint} />
      </mesh>
      <mesh position={[0, (belt + d.top) / 2, -d.length / 2 - 0.04]}>
        <boxGeometry args={[0.03, d.top - belt - 0.06, d.length - 0.12]} />
        <meshPhysicalMaterial {...GLASS} />
      </mesh>
    </group>
  )
}

/** Patrol car light bar: red and blue blocks that alternate while the siren is on. */
function LightBar({ live, roof }: { live: LiveVehicle | null; roof: number }) {
  const mats = useMemo(
    () => ({
      red: new MeshStandardMaterial({ color: '#5a0d12', emissive: '#ff1a2a', emissiveIntensity: 0 }),
      blue: new MeshStandardMaterial({ color: '#0d1d5a', emissive: '#2a5cff', emissiveIntensity: 0 }),
    }),
    [],
  )
  useDisposeOnUnmount(mats, (m) => {
    m.red.dispose()
    m.blue.dispose()
  })
  useFrame(({ clock }) => {
    const on = live?.siren ?? false
    const t = clock.elapsedTime * 6
    const phase = Math.floor(t) % 2 === 0
    const strobe = 0.5 + 0.5 * Math.sin(t * 9)
    mats.red.emissiveIntensity = on && phase ? 3 + strobe * 3 : 0.15
    mats.blue.emissiveIntensity = on && !phase ? 3 + strobe * 3 : 0.15
  })
  return (
    <group position={[0, roof, -0.2]}>
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[1.2, 0.06, 0.3]} />
        <meshStandardMaterial color="#222" roughness={0.6} />
      </mesh>
      <mesh position={[0.32, 0.1, 0]} material={mats.red}>
        <boxGeometry args={[0.5, 0.1, 0.26]} />
      </mesh>
      <mesh position={[-0.32, 0.1, 0]} material={mats.blue}>
        <boxGeometry args={[0.5, 0.1, 0.26]} />
      </mesh>
    </group>
  )
}

function TaxiSign({ roof }: { roof: number }) {
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#f2c200', emissive: '#ffcc22', emissiveIntensity: 0.2 }), [])
  useDisposeOnUnmount(mat, (m) => m.dispose())
  useFrame(() => {
    mat.emissiveIntensity = 0.15 + nightUniform.value * 1.6
  })
  return (
    <mesh position={[0, roof + 0.1, -0.15]} material={mat}>
      <boxGeometry args={[0.62, 0.2, 0.26]} />
    </mesh>
  )
}

/**
 * Figures at the wheel: the player's own look when they drive this car, a crowd rig in the driver's shirt for traffic
 * and patrols. They play the UAL Driving_Loop seated, as children of the sprung body, so they ride with the car.
 */
function Drivers({ spec, live }: { spec: VehicleSpec; live: LiveVehicle | null }) {
  const self = useHumans(1)[0]!
  const npc = useHumans(1, true)[0]!
  const shirt = useRef('')
  useFrame(({ camera }, dt) => {
    const who = live?.occupant ?? 'none'
    self.model.visible = who === 'player'
    npc.model.visible = !!live && (who === 'npc' || who === 'cop') && Math.hypot(live.x - camera.position.x, live.z - camera.position.z) < 55
    if (self.model.visible) self.animate('Driving_Loop', dt)
    if (npc.model.visible) {
      if (live && shirt.current !== live.driverShirt) {
        shirt.current = live.driverShirt
        npc.dress(live.driverShirt)
      }
      npc.animate('Driving_Loop', dt)
    }
  })
  const [sx, sy, sz] = spec.seat
  return (
    <group position={[sx, sy, sz]}>
      <primitive object={self.model} scale={0.91} />
      <primitive object={npc.model} scale={0.91} />
    </group>
  )
}

const ROOF = { litoral: 1.46, jeep: 2.0, pickup: 1.82 } as const

/** Any vehicle kind, origin on the ground under its centre, nose towards +z. */
export function VehicleModel({ spec, paint, parts, live }: { spec: VehicleSpec; paint: string; parts: CarParts; live: LiveVehicle | null }) {
  const panels = useMemo(bodyPanels, [])
  useDisposeOnUnmount(panels, p => p.dispose())
  useFrame(() => {
    if (live) panels.update(parts.body.current, live.damage.dents)
  })
  const [fl, fr, rl, rr] = parts.spin
  const r = spec.wheelRadius
  const scale = r / 0.32
  const half = spec.collider.halfExtents
  return (
    <group>
      <GroundShade width={half[0] * 3.6} length={half[2] * 2.9} height={0.034} />
      <group ref={parts.body}>
        {spec.body === 'litoral' ? <LitoralBody paint={paint} /> : <BuiltBody which={spec.body} paint={paint} />}
        <Cabin spec={spec} />
        <Door spec={spec} paint={paint} live={live} />
        <Drivers spec={spec} live={live} />
        {spec.kind === 'police' && <LightBar live={live} roof={ROOF.litoral} />}
        {spec.kind === 'taxi' && <TaxiSign roof={ROOF.litoral} />}
      </group>
      <group ref={parts.steerFL} position={[spec.track, r, spec.axleFront]}>
        <Wheel spin={fl} scale={scale} />
      </group>
      <group ref={parts.steerFR} position={[-spec.track, r, spec.axleFront]}>
        <Wheel spin={fr} scale={scale} />
      </group>
      <group position={[spec.track, r, spec.axleRear]}>
        <Wheel spin={rl} scale={scale} />
      </group>
      <group position={[-spec.track, r, spec.axleRear]}>
        <Wheel spin={rr} scale={scale} />
      </group>
    </group>
  )
}
