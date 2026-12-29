import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, FrontSide, MeshStandardMaterial, SphereGeometry, Vector3, type BufferGeometry, type Group, type Mesh, type Object3D, type Side } from 'three'
import { GroundShade } from '../StreetKit'
import type { Human } from '../player/humans'
import { nightUniform } from '../timeOfDay'
import { lookOf } from '../people/looks'
import { useCastHumans, useCitizens, useHero } from '../player/humans'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { distantCar, useCar } from './cars'
import { bodyPanels, PANELS } from './damage'
import { useOffroad } from './offroad'
import { useMoto } from './motos'
import { rideAsDriver, rideAsPassenger } from './moto'
import { driveSeated } from './driving'
import { doorHandle } from './boardPath'
import type { CarParts, Ref } from './carParts'
import { boarding, fleet, playerCar, type LiveVehicle } from './fleet'
import type { BikeId } from './bikeSpecs'
import type { CarId, MotoId, VehicleSpec } from './kinds'

const SOOT = new MeshStandardMaterial({ color: '#17130f', roughness: 0.96, metalness: 0.1, side: DoubleSide })
const GLASS = { color: '#14262f', metalness: 0.35, roughness: 0.06, transparent: true, opacity: 0.5, depthWrite: false } as const

/** `gaps`: the vertex colours darken the panel gaps. */
function Paint({ paint, side = DoubleSide, gaps = false }: { paint: string; side?: Side; gaps?: boolean }) {
  const finish = parseInt(paint.slice(1),16) % 3
  return <meshPhysicalMaterial color={paint} metalness={finish === 0 ? .26 : .58} roughness={.2 + finish*.08} clearcoat={1} clearcoatRoughness={0.14} side={side} vertexColors={gaps} />
}

/** Lamps as they look switched on by day; the beams are lights of their own (VehicleFleet). */
function Lamps({ front, rear, live }: { front: BufferGeometry; rear: BufferGeometry; live: LiveVehicle | null }) {
  return (
    <>
      <mesh geometry={front}>
        <meshStandardMaterial emissive="#ffedc5" emissiveIntensity={2.3} />
      </mesh>
      <TailLamp geometry={rear} live={live} />
    </>
  )
}

/** Red behind, brighter with the foot on the brake. */
function TailLamp({ geometry, live }: { geometry: BufferGeometry; live: LiveVehicle | null }) {
  const lamp = useRef<MeshStandardMaterial>(null)
  useFrame(() => {
    if (lamp.current && live) lamp.current.emissiveIntensity = live.occupant !== 'none' && live.car.braking ? 3.4 : 0.55
  })
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial ref={lamp} color="#7a0d12" roughness={0.18} emissive="#ff1522" emissiveIntensity={0.55} />
    </mesh>
  )
}

const BULB = new SphereGeometry(1, 8, 6)
const AMBER = new MeshStandardMaterial({ color: '#ff9a1f', emissive: '#ff8a10', emissiveIntensity: 3.2 })
const WHITE = new MeshStandardMaterial({ color: '#ffffff', emissive: '#f4f6ff', emissiveIntensity: 2.4 })

/** Indicators at the four corners and the reversing lamps, there only while they are lit. */
function Signals({ spec, live }: { spec: VehicleSpec; live: LiveVehicle }) {
  const left = useRef<Group>(null)
  const right = useRef<Group>(null)
  const back = useRef<Group>(null)
  useFrame(({ clock }) => {
    const on = live.occupant === 'npc' && !live.condition.burnt
    const lit = on && live.driver.signal !== 0 && (clock.elapsedTime * 1.5 + live.id * 0.37) % 1 < 0.5
    if (left.current) left.current.visible = lit && live.driver.signal === 1
    if (right.current) right.current.visible = lit && live.driver.signal === -1
    if (back.current) back.current.visible = live.occupant !== 'none' && live.car.speed < -0.2 && live.car.gear < 0
  })
  const [hw] = spec.collider.halfExtents
  const [y, z] = [spec.lampY, spec.nose]
  const pair = (side: number) => (
    <>
      <mesh geometry={BULB} material={AMBER} position={[side * (hw - 0.14), y, z - 0.2]} scale={[0.09, 0.05, 0.09]} />
      <mesh geometry={BULB} material={AMBER} position={[side * (hw - 0.12), y + 0.14, -z + 0.12]} scale={[0.07, 0.06, 0.08]} />
    </>
  )
  return (
    <>
      <group ref={left} visible={false}>{pair(1)}</group>
      <group ref={right} visible={false}>{pair(-1)}</group>
      <group ref={back} visible={false}>
        {[1, -1].map((side) => (
          <mesh key={side} geometry={BULB} material={WHITE} position={[side * (hw - 0.24), y + 0.08, -z + 0.08]} scale={[0.06, 0.05, 0.06]} />
        ))}
      </group>
    </>
  )
}

/** Marks what a distant car leaves out (DistantCar). */
const PART = { part: true } as const

/** One of the real cars (cars.ts). Everything but the driver's door, which swings on its own. */
function CarBody({ id, paint, live }: { id: CarId; paint: string; live: LiveVehicle | null }) {
  const part = useCar(id)
  const cabin = useRef<Mesh>(null)
  // Behind dark glass nobody can tell the interior from further away.
  useFrame(({ camera }) => {
    if (cabin.current && live) cabin.current.visible = Math.hypot(live.x - camera.position.x, live.z - camera.position.z) < 28
  })
  return (
    <>
      <mesh geometry={part.Paint} userData={PART} castShadow receiveShadow>
        <Paint paint={paint} side={FrontSide} gaps />
      </mesh>
      <mesh geometry={part.Trim} userData={PART} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.48} metalness={0.15} side={DoubleSide} />
      </mesh>
      <mesh geometry={part.Glass} userData={PART}>
        <meshPhysicalMaterial {...GLASS} />
      </mesh>
      <Lamps front={part.Front} rear={part.Rear} live={live} />
      <mesh ref={cabin} geometry={part.Cabin} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.72} metalness={0.05} side={DoubleSide} />
      </mesh>
    </>
  )
}

/** Metres from which a car is drawn in one piece, and how much closer it has to come to be drawn in parts again. */
const ONE_PIECE = 38
const PARTS_AGAIN = 4

/**
 * A car in the distance: the same shapes joined by material, 3 draws and 2 shadows instead of 10 and 8. The wheels do
 * not turn, which nobody can tell from there. A dented, burnt or open car keeps its parts, and so does the player's.
 */
function DistantCar({ id, paint, live }: { id: CarId; paint: string; live: LiveVehicle }) {
  const joined = distantCar(id, useCar(id))
  const group = useRef<Group>(null)
  const far = useRef(false)
  useFrame(({ camera }) => {
    const g = group.current
    if (!g) return
    const whole = live.damage.dents.length === 0 && !live.condition.burnt && live.door < 0.01 && live.role !== 'player'
    const now = whole && Math.hypot(live.x - camera.position.x, live.z - camera.position.z) > ONE_PIECE - (far.current ? PARTS_AGAIN : 0)
    if (now === far.current) return
    far.current = g.visible = now
    // The parts hang from the body and from the four wheels beside it.
    g.parent?.parent?.traverse((o) => {
      if (o.userData.part) o.visible = !now
    })
  })
  return (
    <group ref={group} visible={false}>
      <mesh geometry={joined.Paint} castShadow receiveShadow>
        <Paint paint={paint} side={FrontSide} gaps />
      </mesh>
      <mesh geometry={joined.Trim} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.48} metalness={0.2} side={DoubleSide} />
      </mesh>
      <mesh geometry={joined.Glass}>
        <meshPhysicalMaterial {...GLASS} />
      </mesh>
    </group>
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
        <mesh geometry={part.DoorPaint} userData={PART} castShadow receiveShadow>
          <Paint paint={paint} gaps />
        </mesh>
        <mesh geometry={part.DoorTrim} userData={PART} castShadow receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.48} metalness={0.15} side={DoubleSide} />
        </mesh>
        <mesh geometry={part.DoorGlass} userData={PART}>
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
      <mesh geometry={part.Wheel} rotation-y={flip ? Math.PI : 0} userData={PART} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.5} metalness={0.3} />
      </mesh>
    </group>
  )
}

/** The 4x4: bodywork, black parts and cabin; the closed version adds doors, roof and side windows. */
function OffroadBody({ paint, open, live }: { paint: string; open: boolean; live: LiveVehicle | null }) {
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
      <Lamps front={part.Front} rear={part.Rear} live={live} />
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
  const npc = useCitizens(1)[0]!
  const seat = useRef<Group>(null)
  const shirt = useRef('')
  useFrame(({ camera }, dt) => {
    const who = live?.occupant ?? 'none'
    if (live) {
      live.seat = seat.current
      live.riders[0] = npc
    }
    npc.model.visible = !!live && (who === 'npc' || who === 'cop') && Math.hypot(live.x - camera.position.x, live.z - camera.position.z) < 55
    if (npc.model.visible) {
      if (live && shirt.current !== live.driverShirt) {
        shirt.current = live.driverShirt
        npc.be(lookOf('driver' + live.id, { top: live.driverShirt, plain: who === 'cop' }))
      }
      // Behind the glass there is less to see.
      if (live) npc.seenFrom(10 + Math.hypot(live.x - camera.position.x, live.z - camera.position.z))
      const near = live && seat.current?.parent && Math.hypot(live.x - camera.position.x, live.z - camera.position.z) < 18
      if (near) driveSeated(npc, live, seat.current!.parent as Group)
      npc.animate('Driving_Loop', dt)
    }
  })
  return (
    <group ref={seat} position={spec.seat as [number, number, number]}>
      <primitive object={npc.model} scale={0.91} />
    </group>
  )
}

/** Whoever rides the motorbike: somebody from the crowd on their own, or two robbers with their caps on. */
function Riders({ spec, live }: { spec: VehicleSpec; live: LiveVehicle }) {
  const m = spec.moto!
  return (
    <>
      <RiderSeat spec={spec} live={live} />
      {live.gang ? <GangRiders live={live} seat={spec.seat} pillion={m.pillion} /> : <CrowdRider live={live} seat={spec.seat} />}
    </>
  )
}

/** Where the player's own figure is mounted. */
function RiderSeat({ spec, live }: { spec: VehicleSpec; live: LiveVehicle }) {
  const seat = useRef<Group>(null)
  useFrame(() => {
    live.seat = seat.current
  })
  return <group ref={seat} position={spec.seat as [number, number, number]} />
}

const inView = (live: LiveVehicle, camera: { position: { x: number; z: number } }, range: number): boolean =>
  live.occupant === 'npc' && Math.hypot(live.x - camera.position.x, live.z - camera.position.z) < range

function CrowdRider({ live, seat }: { live: LiveVehicle; seat: VehicleSpec['seat'] }) {
  const rider = useCitizens(1)[0]!
  const look = useMemo(() => lookOf('driver' + live.id, { top: live.driverShirt }), [live])
  useFrame(({ camera }, dt) => {
    live.riders[0] = rider
    rider.model.visible = inView(live, camera, 85)
    if (!rider.model.visible || !live.seat?.parent) return
    rider.be(look)
    rider.seenFrom(Math.hypot(live.x - camera.position.x, live.z - camera.position.z))
    rideAsDriver(rider, live, live.seat.parent as Group, dt)
  })
  return <primitive object={rider.model} scale={0.91} position={seat as [number, number, number]} />
}

function GangRiders({ live, seat, pillion }: { live: LiveVehicle; seat: VehicleSpec['seat']; pillion: VehicleSpec['seat'] }) {
  const [driver, passenger] = useCastHumans('chorro', 2) as [Human, Human]
  useFrame(({ camera }, dt) => {
    live.riders[0] = driver
    live.riders[1] = passenger
    driver.model.visible = inView(live, camera, 110)
    passenger.model.visible = driver.model.visible && !!live.gang?.passenger
    const frame = live.seat?.parent as Group | undefined
    if (!frame) return
    if (driver.model.visible) rideAsDriver(driver, live, frame, dt)
    if (passenger.model.visible) rideAsPassenger(passenger, live, frame, dt)
  })
  return (
    <>
      <primitive object={driver.model} scale={0.91} position={seat as [number, number, number]} />
      <primitive object={passenger.model} scale={0.91} position={pillion as [number, number, number]} />
    </>
  )
}

/** A motorbike: everything leans together, and the fork turns about its own raked axis. */
function MotoModel({ spec, paint, parts, live }: { spec: VehicleSpec; paint: string; parts: CarParts; live: LiveVehicle | null }) {
  const part = useMoto(spec.kind as MotoId | BikeId)
  const crank = useRef<Group>(null)
  useFrame(() => {
    if (crank.current && live) crank.current.rotation.x = live.crank
  })
  const m = spec.moto!
  const [front, , rear] = parts.spin
  const r = spec.wheelRadius
  const [hy, hz] = m.head
  const trim = <meshStandardMaterial vertexColors roughness={0.42} metalness={0.35} side={DoubleSide} />
  const wheel = (spin: Ref) => (
    <group ref={spin}>
      <mesh geometry={part.Wheel} castShadow>
        <meshStandardMaterial vertexColors roughness={0.5} metalness={0.4} side={DoubleSide} />
      </mesh>
    </group>
  )
  return (
    <group ref={parts.body}>
      <mesh geometry={part.Paint} castShadow receiveShadow>
        <Paint paint={paint} />
      </mesh>
      <mesh geometry={part.Trim} castShadow receiveShadow>
        {trim}
      </mesh>
      <TailLamp geometry={part.Rear} live={live} />
      <group position={[0, hy, hz]} rotation-x={-m.rake}>
        <group ref={parts.steerFL}>
          <group rotation-x={m.rake} position={[0, 0, 0]}>
            <group position={[0, -hy, -hz]}>
              <mesh geometry={part.ForkPaint} castShadow receiveShadow>
                <Paint paint={paint} />
              </mesh>
              <mesh geometry={part.ForkTrim} castShadow receiveShadow>
                {trim}
              </mesh>
              <mesh geometry={part.Front}>
                <meshStandardMaterial emissive="#ffedc5" emissiveIntensity={2} />
              </mesh>
              <group position={[0, r, spec.axleFront]}>{wheel(front)}</group>
            </group>
          </group>
        </group>
      </group>
      <group position={[0, r, spec.axleRear]}>{wheel(rear)}</group>
      {part.Crank && (
        <group ref={crank} position={[0, m.peg[1], m.peg[2]]}>
          <mesh geometry={part.Crank} castShadow>
            {trim}
          </mesh>
        </group>
      )}
      {live && <Riders spec={spec} live={live} />}
    </group>
  )
}

const inner = new Vector3()

/** The chosen character at the wheel of whichever car the player drives: one rig that changes seats. */
export function PlayerAtWheel() {
  const self = useHero()
  useEffect(() => () => void self.model.removeFromParent(), [self])
  useFrame((_, dt) => {
    const car = playerCar()
    const seat = car?.occupant === 'player' ? car.seat : null
    self.model.visible = seat !== null
    fleet.hero = self
    if (!seat) return
    if (self.model.parent !== seat) {
      self.model.scale.setScalar(0.91)
      seat.add(self.model)
    }
    if (car!.spec.moto) {
      car!.riders[0] = self
      if (seat.parent) rideAsDriver(self, car!, seat.parent as Group, dt)
      return
    }
    if (seat.parent) driveSeated(self, car!, seat.parent as Group)
    // Left hand on the door while it opens or closes.
    if (car!.door > 0.04 && !car!.spec.open && seat.parent) {
      seat.parent.updateWorldMatrix(true, false)
      inner.set(...doorHandle(car!.spec, car!.door, 0.1)).applyMatrix4(seat.parent.matrixWorld)
      self.hold('armL', inner, boarding.phase === 'exitOpen' ? Math.min(1, boarding.t / 0.15) : Math.min(1, car!.door * 2))
    }
    self.animate('Driving_Loop', dt)
  })
  return null
}

/** Any vehicle kind, origin on the ground under its centre, nose towards +z. */
export function VehicleModel({ spec, paint, parts, live }: { spec: VehicleSpec; paint: string; parts: CarParts; live: LiveVehicle | null }) {
  const root = useRef<Group>(null)
  const charred = useRef(false)
  const panels = useMemo(bodyPanels, [])
  useDisposeOnUnmount(panels, p => p.dispose())
  useFrame(() => {
    if (!live) return
    panels.update(parts.body.current, live.damage.dents)
    // Burnt out: every painted, plastic and glass part goes black. The figures in it are not part of the car.
    if (live.condition.burnt && !charred.current && root.current) {
      charred.current = true
      const people = new Set<Object3D>(live.riders.map((h) => h.model))
      if (fleet.hero) people.add(fleet.hero.model)
      const burn = (o: Object3D): void => {
        if (people.has(o)) return
        const mesh = o as Mesh
        if (mesh.isMesh) {
          // The glass is gone and the lamps are out.
          const m = mesh.material as MeshStandardMaterial
          if (m.transparent) mesh.visible = false
          else mesh.material = SOOT
        }
        o.children.forEach(burn)
      }
      burn(root.current)
    }
  })
  const [fl, fr, rl, rr] = parts.spin
  const r = spec.wheelRadius
  const half = spec.collider.halfExtents
  if (spec.moto)
    return (
      <group ref={root}>
        <GroundShade width={half[0] * 3} length={half[2] * 2.4} height={0.034} />
        <MotoModel spec={spec} paint={paint} parts={parts} live={live} />
      </group>
    )
  const id = spec.body === 'car' ? (spec.kind as CarId) : null
  const wheel = (spin: Ref, right: boolean) => (id ? <CarWheel id={id} spin={spin} flip={right} /> : <OffroadWheel spin={spin} flip={right} />)
  return (
    <group ref={root}>
      <GroundShade width={half[0] * 3.6} length={half[2] * 2.9} height={0.034} />
      <group ref={parts.body}>
        {id ? <CarBody id={id} paint={paint} live={live} /> : <OffroadBody paint={paint} open={!!spec.open} live={live} />}
        {id ? <CarDoor id={id} spec={spec} paint={paint} live={live} /> : !spec.open && <Door spec={spec} paint={paint} live={live} />}
        {id && live && <DistantCar id={id} paint={paint} live={live} />}
        <Drivers spec={spec} live={live} />
        {live && <Signals spec={spec} live={live} />}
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
