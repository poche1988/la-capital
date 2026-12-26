import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, FrontSide, MeshStandardMaterial, type BufferGeometry, type Group, type Side } from 'three'
import { GroundShade } from '../StreetKit'
import { nightUniform } from '../timeOfDay'
import { useHero, useHumans } from '../player/humans'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { useCar } from './cars'
import { bodyPanels, PANELS } from './damage'
import { useOffroad } from './offroad'
import type { CarParts, Ref } from './carParts'
import { playerCar, type LiveVehicle } from './fleet'
import type { CarId, VehicleSpec } from './kinds'

const GLASS = { color: '#14262f', metalness: 0.35, roughness: 0.06, transparent: true, opacity: 0.72, depthWrite: false } as const

/** `gaps`: the vertex colours darken the panel gaps. */
function Paint({ paint, side = DoubleSide, gaps = false }: { paint: string; side?: Side; gaps?: boolean }) {
  const finish = parseInt(paint.slice(1),16) % 3
  return <meshPhysicalMaterial color={paint} metalness={finish === 0 ? .26 : .58} roughness={.2 + finish*.08} clearcoat={1} clearcoatRoughness={0.14} side={side} vertexColors={gaps} />
}

/** Lamps as they look switched on by day; the beams are lights of their own (VehicleFleet). */
function Lamps({ front, rear }: { front: BufferGeometry; rear: BufferGeometry }) {
  return (
    <>
      <mesh geometry={front}>
        <meshStandardMaterial emissive="#ffedc5" emissiveIntensity={2.3} />
      </mesh>
      <mesh geometry={rear}>
        <meshStandardMaterial color="#7a0d12" roughness={0.18} emissive="#ff1522" emissiveIntensity={0.55} />
      </mesh>
    </>
  )
}

/** One of the real cars (cars.ts). Everything but the driver's door, which swings on its own. */
function CarBody({ id, paint }: { id: CarId; paint: string }) {
  const part = useCar(id)
  return (
    <>
      <mesh geometry={part.Paint} castShadow receiveShadow>
        <Paint paint={paint} side={FrontSide} gaps />
      </mesh>
      <mesh geometry={part.Trim} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.48} metalness={0.15} side={DoubleSide} />
      </mesh>
      <mesh geometry={part.Glass}>
        <meshPhysicalMaterial {...GLASS} />
      </mesh>
      <Lamps front={part.Front} rear={part.Rear} />
    </>
  )
}

/** The driver's door of a real car, cut out of its own body. damage.ts dents it with the panels around it. */
function CarDoor({ id, spec, paint, live }: { id: CarId; spec: VehicleSpec; paint: string; live: LiveVehicle | null }) {
  const part = useCar(id)
  const hinge = useRef<Group>(null)
  useFrame(() => {
    if (hinge.current && live) hinge.current.rotation.y = -live.door * 1.15
  })
  const { side, front } = spec.door
  return (
    <group ref={hinge} position={[side, 0, front]}>
      <group position={[-side, 0, -front]} userData={PANELS}>
        <mesh geometry={part.DoorPaint} castShadow receiveShadow>
          <Paint paint={paint} gaps />
        </mesh>
        <mesh geometry={part.DoorTrim} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.48} metalness={0.15} side={DoubleSide} />
        </mesh>
        <mesh geometry={part.DoorGlass}>
          <meshPhysicalMaterial {...GLASS} />
        </mesh>
      </group>
    </group>
  )
}

function CarWheel({ id, spin, flip }: { id: CarId; spin: Ref; flip: boolean }) {
  const part = useCar(id)
  return (
    <group ref={spin}>
      <mesh geometry={part.Wheel} rotation-y={flip ? Math.PI : 0} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  )
}

/** The 4x4: bodywork, black parts and cabin; the closed version adds doors, roof and side windows. */
function OffroadBody({ paint, open }: { paint: string; open: boolean }) {
  const part = useOffroad()
  return (
    <>
      <mesh geometry={part.Paint} castShadow receiveShadow>
        <Paint paint={paint} />
      </mesh>
      <mesh geometry={part.Trim} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.62} metalness={0.12} />
      </mesh>
      <mesh geometry={part.Glass}>
        <meshPhysicalMaterial {...GLASS} opacity={0.28} />
      </mesh>
      <Lamps front={part.Front} rear={part.Rear} />
      {!open && (
        <>
          <mesh geometry={part.Doors} castShadow receiveShadow>
            <Paint paint={paint} />
          </mesh>
          <mesh geometry={part.DoorTrim} castShadow receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.7} />
          </mesh>
          <mesh geometry={part.TopGlass}>
            <meshPhysicalMaterial {...GLASS} />
          </mesh>
        </>
      )}
    </>
  )
}

function OffroadWheel({ spin, flip }: { spin: Ref; flip: boolean }) {
  const part = useOffroad()
  return (
    <group ref={spin}>
      <mesh geometry={part.Wheel} rotation-y={flip ? Math.PI : 0} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.6} metalness={0.25} />
      </mesh>
    </group>
  )
}

/** The driver's door of the closed 4x4: hidden while shut (the body already shows it), swings out from its front hinge when used. */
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
function LightBar({ live, roof }: { live: LiveVehicle | null; roof: readonly [number, number] }) {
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
    <group position={[0, roof[0] - 0.01, roof[1]]}>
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

function TaxiSign({ roof }: { roof: readonly [number, number] }) {
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#f2c200', emissive: '#ffcc22', emissiveIntensity: 0.2 }), [])
  useDisposeOnUnmount(mat, (m) => m.dispose())
  useFrame(() => {
    mat.emissiveIntensity = 0.15 + nightUniform.value * 1.6
  })
  return (
    <mesh position={[0, roof[0] + 0.08, roof[1]]} material={mat}>
      <boxGeometry args={[0.62, 0.2, 0.26]} />
    </mesh>
  )
}

/**
 * Traffic drivers and officers at the wheel: a crowd rig in the driver's shirt playing the UAL Driving_Loop, as a
 * child of the sprung body, so it rides with the car. The player's own figure joins the same seat (PlayerAtWheel).
 */
function Drivers({ spec, live }: { spec: VehicleSpec; live: LiveVehicle | null }) {
  const npc = useHumans(1, true)[0]!
  const seat = useRef<Group>(null)
  const shirt = useRef('')
  useFrame(({ camera }, dt) => {
    const who = live?.occupant ?? 'none'
    if (live) live.seat = seat.current
    npc.model.visible = !!live && (who === 'npc' || who === 'cop') && Math.hypot(live.x - camera.position.x, live.z - camera.position.z) < 55
    if (npc.model.visible) {
      if (live && shirt.current !== live.driverShirt) {
        shirt.current = live.driverShirt
        npc.dress(live.driverShirt)
      }
      npc.animate('Driving_Loop', dt)
    }
  })
  return (
    <group ref={seat} position={spec.seat as [number, number, number]}>
      <primitive object={npc.model} scale={0.91} />
    </group>
  )
}

/** The chosen character at the wheel of whichever car the player drives: one rig that changes seats. */
export function PlayerAtWheel() {
  const self = useHero()
  useEffect(() => () => void self.model.removeFromParent(), [self])
  useFrame((_, dt) => {
    const car = playerCar()
    const seat = car?.occupant === 'player' ? car.seat : null
    self.model.visible = seat !== null
    if (!seat) return
    if (self.model.parent !== seat) {
      self.model.scale.setScalar(0.91)
      seat.add(self.model)
    }
    self.animate('Driving_Loop', dt)
  })
  return null
}

/** Any vehicle kind, origin on the ground under its centre, nose towards +z. */
export function VehicleModel({ spec, paint, parts, live }: { spec: VehicleSpec; paint: string; parts: CarParts; live: LiveVehicle | null }) {
  const panels = useMemo(bodyPanels, [])
  useDisposeOnUnmount(panels, p => p.dispose())
  useFrame(() => {
    if (live) panels.update(parts.body.current, live.damage.dents)
  })
  const [fl, fr, rl, rr] = parts.spin
  const r = spec.wheelRadius
  const half = spec.collider.halfExtents
  const id = spec.body === 'car' ? (spec.kind as CarId) : null
  const wheel = (spin: Ref, right: boolean) => (id ? <CarWheel id={id} spin={spin} flip={right} /> : <OffroadWheel spin={spin} flip={right} />)
  return (
    <group>
      <GroundShade width={half[0] * 3.6} length={half[2] * 2.9} height={0.034} />
      <group ref={parts.body}>
        {id ? <CarBody id={id} paint={paint} /> : <OffroadBody paint={paint} open={!!spec.open} />}
        {id ? <CarDoor id={id} spec={spec} paint={paint} live={live} /> : !spec.open && <Door spec={spec} paint={paint} live={live} />}
        <Drivers spec={spec} live={live} />
        {spec.kind === 'police' && spec.roof && <LightBar live={live} roof={spec.roof} />}
        {spec.kind === 'taxi' && spec.roof && <TaxiSign roof={spec.roof} />}
      </group>
      <group ref={parts.steerFL} position={[spec.track, r, spec.axleFront]}>
        {wheel(fl, false)}
      </group>
      <group ref={parts.steerFR} position={[-spec.track, r, spec.axleFront]}>
        {wheel(fr, true)}
      </group>
      <group position={[spec.track, r, spec.axleRear]}>
        {wheel(rl, false)}
      </group>
      <group position={[-spec.track, r, spec.axleRear]}>
        {wheel(rr, true)}
      </group>
    </group>
  )
}
