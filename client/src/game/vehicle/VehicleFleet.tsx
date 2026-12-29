import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { FogExp2, Frustum, Matrix4, Object3D, Sphere, type Camera, type PointLight, type SpotLight } from 'three'
import { consumeInteract } from '../input/input'
import { useQualitySettings } from '../quality/quality'
import { playerRig } from '../player/rig'
import { reliefAt } from '../../world/relief'
import { combat } from '../combat/combat'
import { gun, holster } from '../combat/gun'
import { nightUniform } from '../timeOfDay'
import { loadedChunks, type RoadSpot } from '../realWorld/chunkStore'
import { floorAt } from '../realWorld/bridgeData'
import { applyRules } from '../realWorld/landmarkRules'
import type { WorldIndex } from '../realWorld/types'
import { clearWanted, coolDown, starsFor, unitsFor, wanted } from '../police/wanted'
import { patrolControls } from '../police/patrol'
import { AFLOAT } from './floating'
import { fly, flyInteract } from '../fly/fly'
import { boarding, COP_SHIRT, fleet, playerCar, useFleet, type LiveVehicle } from './fleet'
import { interact, forceOut, nearestEnterable, stepBoarding, type Probe } from './boardingLogic'
import { pickPaint, pickTrafficKind, toWorld, VEHICLES } from './kinds'
import { PROWL } from './gang'
import { dangerAt, gangEvery, gangSize } from '../realWorld/barrios'
import { buildPath, laneOffset, sampleAt } from './pathFollow'
import { buildGraph, extendTrip, placesOn, startTrip } from './roadGraph'
import { useVehicleHud, drive } from './vehicleStore'
import { Vehicle } from './Vehicle'
import { PlayerAtWheel, VehicleModel } from './VehicleModel'
import { useCarParts } from './carParts'
import { gpu } from '../gpu/registry'
import type { VehicleKind } from './kinds'

/** Traffic comes and goes in the fog, behind buildings or behind the player's back, and never closer than NEAREST. */
const BEYOND_FOG = 40
const KEEP_BEYOND = 80
/** On a clear day the fog hides nothing for a long way; past this many metres a car is a speck. */
const SPECK = 300
const NEAREST = 45
/** While the loading screen covers the game the streets fill up at once, also close by. */
const FILL_SECONDS = 4
const NEAREST_AT_START = 22
/** Sectors around the player whose streets are known. */
const STREET_RADIUS = 2
const POLICE_GONE = 260
/** Seconds stopped beside a patrol car before the player is arrested in their car. */
const BUST_TIME = 2.5
/** Seconds before the first pair of robbers on a motorbike shows up, and between one pair and the next. */
/** Share of the wait already gone at the start (barrios.ts says how long it is in each part of the city). */
const GANG_START = 0.35

/** Seconds between one roadblock and the next. */
const BLOCK_EVERY = 22

/** Nearest point on a road to (x, z) and the heading of the street there. */
function placeOnRoad(road: RoadSpot, x: number, z: number, lane: number): { x: number; z: number; yaw: number; distance: number } {
  const path = buildPath(road.points)
  let best = 0
  let bestD = Infinity
  for (let d = 0; d <= path.length; d += 3) {
    const s = sampleAt(path, d)
    const dist = Math.hypot(s.x - x, s.z - z)
    if (dist < bestD) [best, bestD] = [d, dist]
  }
  const s = laneOffset(sampleAt(path, best), lane)
  return { x: s.x, z: s.z, yaw: s.yaw, distance: best }
}

/** Places given out in this frame, before those vehicles exist. */
const taken: { readonly x: number; readonly z: number }[] = []

function clearOf(x: number, z: number, gap: number): boolean {
  for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < gap) return false
  for (const v of fleet.live.values()) if (Math.hypot(v.x - x, v.z - z) < gap) return false
  return Math.hypot(playerRig.position.x - x, playerRig.position.z - z) > 8
}

/** The one headlight beam (lights are costly: their count must not change) rides on the player's car. */
function PlayerHeadlights() {
  const light = useRef<SpotLight>(null)
  const target = useMemo(() => new Object3D(), [])
  useFrame(() => {
    const l = light.current
    const v = fleet.playerCarId === null ? undefined : fleet.live.get(fleet.playerCarId)
    if (!l) return
    if (!v) {
      l.intensity = 0
      return
    }
    const yaw = v.car.yaw
    const [lx, lz] = toWorld(0, v.spec.nose, { x: v.x, z: v.z, yaw })
    const [tx, tz] = toWorld(0, v.spec.nose + 10, { x: v.x, z: v.z, yaw })
    l.position.set(lx, v.y + v.spec.lampY + reliefAt(lx, lz), lz)
    target.position.set(tx, v.y + reliefAt(tx, tz), tz)
    target.updateMatrixWorld()
    l.intensity = (v.spec.bike ? 30 : 155) * nightUniform.value ** 2
  })
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} target={target} color="#ffe8b7" distance={23} angle={0.48} penumbra={0.76} intensity={0} />
    </>
  )
}

/** Red and blue flashes on the street around the nearest patrol with its siren on. */
function SirenLights() {
  const red = useRef<PointLight>(null)
  const blue = useRef<PointLight>(null)
  useFrame(({ clock }) => {
    let best: LiveVehicle | null = null
    let bestD = 90
    for (const v of fleet.live.values()) {
      if (!v.siren) continue
      const d = Math.hypot(v.x - playerRig.position.x, v.z - playerRig.position.z)
      if (d < bestD) [best, bestD] = [v, d]
    }
    const phase = Math.floor(clock.elapsedTime * 6) % 2 === 0
    const k = 14 + nightUniform.value * 40
    for (const [ref, on, side] of [
      [red, phase, 0.4],
      [blue, !phase, -0.4],
    ] as const) {
      const l = ref.current
      if (!l) continue
      if (!best) {
        l.intensity = 0
        continue
      }
      const [x, z] = toWorld(side, -0.2, { x: best.x, z: best.z, yaw: best.car.yaw })
      l.position.set(x, best.y + 1.9 + reliefAt(x, z), z)
      l.intensity = on ? k : 0
    }
  })
  return (
    <>
      <pointLight ref={red} color="#ff2030" distance={22} decay={1.6} intensity={0} />
      <pointLight ref={blue} color="#3060ff" distance={22} decay={1.6} intensity={0} />
    </>
  )
}

/** Built otherwise than cars, and seldom there from the start. */
const SAMPLES: readonly VehicleKind[] = ['moto150', 'bici', 'jeep', 'baqueano']

/** Never seen: there for the loading screen to compile what the first of its kind will need (gpu/warm.ts). */
function Sample({ kind }: { kind: VehicleKind }) {
  const parts = useCarParts()
  return <VehicleModel spec={VEHICLES[kind]} paint={VEHICLES[kind].paints[0]!} parts={parts} live={null} />
}

/**
 * All vehicles: renders the fleet, runs getting in/out (E), keeps a handful of traffic cars on the streets around the
 * player, sends patrol cars by wanted level, and arrests the player when the police catch them.
 */
export function VehicleFleet({ index, home, spawn }: { index: WorldIndex; home: RoadSpot; spawn: readonly number[] }) {
  const { fogFar } = useQualitySettings()
  const trafficLimit = fogFar <= 160 ? 12 : fogFar <= 200 ? 20 : 28
  const entries = useFleet((s) => s.entries)
  const clock = useRef({ age: 0, streets: 9, key: '', traffic: 0, police: 0, bust: 0, gang: GANG_START, block: BLOCK_EVERY })
  const hud = useRef({ near: false, driving: false, kmh: 0, health: 1, afloat: false })

  // The player's 4x4 parked by the spawn.
  useEffect(() => {
    const { add, remove } = useFleet.getState()
    const spot = placeOnRoad(home, spawn[0] ?? 0, (spawn[2] ?? 0) + 0, 2.2)
    const path = buildPath(home.points)
    const ahead = sampleAt(path, Math.min(path.length, spot.distance + 8))
    const parked = laneOffset(ahead, 2.2)
    const jeep = add({ kind: 'baqueano', paint: VEHICLES.baqueano.paints[0]!, x: parked.x, z: parked.z, yaw: parked.yaw, role: 'parked' })
    fleet.playerCarId = jeep
    return () => {
      remove(jeep)
    }
  }, [home, spawn])

  const { world, rapier } = useRapier()
  const sights = useMemo(() => new Map<number, { left: number; seen: boolean }>(), [])
  const patrol = useMemo(
    () => (v: LiveVehicle, dt: number) => {
      const target = drive.driving ? drive.car : playerRig.position
      let sight = sights.get(v.id)
      if (!sight) sights.set(v.id, (sight = { left: 0, seen: false }))
      if ((sight.left -= dt) < 0) {
        sight.left = 0.3
        const [dx, dz] = [target.x - v.x, target.z - v.z]
        const d = Math.hypot(dx, dz)
        const still = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS
        sight.seen = d < 12 || (d < 110 && world.castRay(new rapier.Ray({ x: v.x, y: v.y + 1.1, z: v.z }, { x: dx / d, y: 0, z: dz / d }), d, true, still, undefined, undefined, playerRig.body ?? undefined) === null)
        if (sights.size > 40) sights.clear()
      }
      const along = drive.driving ? drive.car.speed : 0
      return patrolControls(v, { x: target.x, z: target.z, driving: drive.driving, calm: starsFor(wanted.heat) === 0, seen: sight.seen, vx: Math.sin(drive.car.yaw) * along, vz: Math.cos(drive.car.yaw) * along }, dt)
    },
    [world, rapier, sights],
  )

  const probe = useMemo<Probe>(() => {
    const still = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS
    return {
      floor(x, z) {
        const from = floorAt(x, z, playerRig.position.y) + 1.4
        const hit = world.castRay(new rapier.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), from + 1.6, true, still)
        return hit ? from - hit.timeOfImpact : 0
      },
      blocked(ax, az, bx, bz) {
        const d = Math.hypot(bx - ax, bz - az)
        return d > 0.01 && world.castRay(new rapier.Ray({ x: ax, y: 0.8 + floorAt(ax, az, playerRig.position.y), z: az }, { x: (bx - ax) / d, y: 0, z: (bz - az) / d }), d, true, still) !== null
      },
    }
  }, [world, rapier])

  /** Can the player not see somebody appear at (x, z)? Too far, out of the picture, or behind a building. */
  const view = useMemo(() => ({ frustum: new Frustum(), matrix: new Matrix4(), ball: new Sphere() }), [])
  const hazy = useRef(fogFar)
  const unseen = (camera: Camera, x: number, z: number, y = 0): boolean => {
    const d = Math.hypot(x - camera.position.x, z - camera.position.z)
    if (d > hazy.current) return true
    view.ball.center.set(x, 1 + y + reliefAt(x, z), z)
    view.ball.radius = 5
    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    if (!view.frustum.intersectsSphere(view.ball)) return true
    const { x: cx, z: cz } = camera.position
    const cy = camera.position.y - reliefAt(cx, cz)
    const still = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS
    // The roof and both ends of the car have to be covered.
    return [[0, 0], [2.5, 2.5], [-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5]].every(([ox = 0, oz = 0]) => {
      const [dx, dy, dz] = [x + ox - cx, 1.7 + y - cy, z + oz - cz]
      const l = Math.hypot(dx, dy, dz)
      return world.castRay(new rapier.Ray({ x: cx, y: cy, z: cz }, { x: dx / l, y: dy / l, z: dz / l }), l - 1, true, still) !== null
    })
  }

  useFrame(({ camera, scene }, delta) => {
    hazy.current = Math.min(SPECK, Math.max(fogFar, scene.fog instanceof FogExp2 ? 1.7 / scene.fog.density : 0))
    const dt = Math.min(delta, 0.1)
    const px = playerRig.position.x
    const pz = playerRig.position.z
    const { add, remove } = useFleet.getState()
    const stars = starsFor(wanted.heat)

    if (consumeInteract() && !flyInteract()) interact(probe)
    stepBoarding(dt, probe)

    // ---- The streets of the sectors around the player ----
    const c = clock.current
    c.age += dt
    c.streets += dt
    if (c.streets > 1) {
      c.streets = 0
      const [cx, cz] = [Math.floor(px / index.chunkSize), Math.floor(pz / index.chunkSize)]
      const near = [...loadedChunks.values()].filter((k) => Math.max(Math.abs(k.cx - cx), Math.abs(k.cz - cz)) <= STREET_RADIUS)
      const key = near.map((k) => k.id).sort().join()
      if (near.length && key !== c.key) {
        c.key = key
        // As drawn: around the park the map is corrected.
        fleet.streets = buildGraph(near.flatMap((k) => applyRules(k).roads))
      }
    }

    // ---- Traffic around the player ----
    const reach = hazy.current + BEYOND_FOG
    const starting = c.age < FILL_SECONDS
    /** A place on the street nobody sees, the best of a few tries: near, and heading for the player. */
    const findPlace = (min: number) => {
      if (!fleet.streets) return null
      const places = [...placesOn(fleet.streets, px, pz, min, reach)]
      let best: (typeof places)[number] | null = null
      let bestScore = Infinity
      for (let n = 0; n < 12 && places.length; n++) {
        const p = places[Math.floor(Math.random() * places.length)]!
        const d = Math.hypot(p.x - px, p.z - pz)
        const towards = (Math.sin(p.yaw) * (px - p.x) + Math.cos(p.yaw) * (pz - p.z)) / d
        const score = d - towards * 50
        if (score < bestScore && clearOf(p.x, p.z, 12) && (starting || unseen(camera, p.x, p.z, p.y))) [best, bestScore] = [p, score]
      }
      return best
    }
    c.traffic += dt
    if (c.traffic > .38 && fleet.streets) {
      c.traffic = 0
      let traffic = 0
      for (const v of fleet.live.values()) {
        const d = Math.hypot(v.x - px, v.z - pz)
        const far = d > hazy.current + KEEP_BEYOND || (d > (v.role === 'police' ? POLICE_GONE : fogFar + KEEP_BEYOND) && unseen(camera, v.x, v.z, v.y))
        // At the end of a dead-end street a car stays until nobody looks.
        const over = v.role === 'traffic' && v.path?.ended && v.path.length - v.travelled < 4 && d > NEAREST && unseen(camera, v.x, v.z, v.y)
        const drowned = v.flood.sunk > 25 && v.occupant === 'none'
        if ((far || over || drowned) && v.occupant !== 'player' && boarding.carId !== v.id) remove(v.id)
        else if (v.role === 'traffic') traffic++
      }
      for (let n = starting ? trafficLimit : 1; n > 0 && traffic < trafficLimit; n--, traffic++) {
        const at = findPlace(starting ? NEAREST_AT_START : NEAREST)
        if (!at) break
        const kind = pickTrafficKind(Math.random())
        const trip = startTrip(fleet.streets, at.exit, at.distance)
        extendTrip(fleet.streets, trip, 80)
        taken.push(at)
        add({ kind, paint: pickPaint(VEHICLES[kind], Math.random()), x: at.x, y: at.y, z: at.z, yaw: at.yaw, role: 'traffic', route: { trip, speed: VEHICLES[kind].bike ? 4.3 + Math.random() * 1.4 : 7 + Math.random() * 4 } })
      }
      taken.length = 0
    }

    // ---- Motochorros, looking for the player through the streets: all the time in a settlement, hardly ever downtown ----
    const danger = dangerAt(px, pz)
    c.gang += dt / gangEvery(danger)
    if (c.gang > 1 && fleet.streets) {
      let riding = 0
      for (const v of fleet.live.values()) if (v.gang) riding++
      const more = gangSize(danger) - riding
      const at = more > 0 ? findPlace(60) : null
      // The second bike comes right behind the first.
      c.gang = at && more > 1 ? 1 - 3 / gangEvery(danger) : 0
      if (at) {
        const trip = startTrip(fleet.streets, at.exit, at.distance)
        extendTrip(fleet.streets, trip, 80, Math.random, playerRig.position)
        add({ kind: 'moto110', paint: pickPaint(VEHICLES.moto110, Math.random()), x: at.x, y: at.y, z: at.z, yaw: at.yaw, role: 'traffic', gang: true, route: { trip, speed: PROWL } })
      } else if (more > 0) c.gang = 1 - 5 / gangEvery(danger)
    }
    for (const v of fleet.live.values()) if (v.gang?.fleeing && Math.hypot(v.x - px, v.z - pz) > 95 && unseen(camera, v.x, v.z, v.y)) remove(v.id)

    // ---- Police ----
    let copCarNear = false
    let patrols = 0
    for (const v of fleet.live.values()) {
      if (v.role !== 'police') continue
      const d = Math.hypot(v.x - px, v.z - pz)
      if (v.occupant === 'cop' || v.deployed) patrols++
      if (d < 60) copCarNear = true
      v.siren = stars > 0 && (v.occupant === 'cop' || v.deployed)
      // Officers get out beside a suspect on foot; they drive on again once the suspect is in a car.
      if (v.occupant === 'cop' && !drive.driving && boarding.phase === 'none' && stars > 0 && d < 14 && Math.abs(v.car.speed) < 0.8 && !v.deployed) {
        v.deployed = true
        v.occupant = 'none'
        v.hold = true
        v.doorTarget = 1
        for (const side of [1, -1]) {
          const [x, z] = toWorld(side * (v.spec.door.side + 0.6), v.spec.door.front - v.spec.door.length * 0.5, { x: v.x, z: v.z, yaw: v.car.yaw })
          combat.spawns.push({ x, z, yaw: Math.atan2(px - x, pz - z), shirt: COP_SHIRT, cop: true, start: 'fight', vx: 0, vz: 0 })
        }
      } else if (v.deployed && v.occupant === 'none' && boarding.carId !== v.id && (drive.driving || stars === 0) && combat.copsNear === 0) {
        v.deployed = false
        v.occupant = 'cop'
        v.hold = false
        v.doorTarget = 0
      }
      if (v.deployed && v.door > 0.9) v.doorTarget = 0
      // No stars: patrols drive off and are recycled out of sight.
      if (stars === 0 && v.occupant === 'cop' && d > 70 && unseen(camera, v.x, v.z, v.y)) remove(v.id)
    }
    clock.current.police += dt
    if (clock.current.police > 2 && patrols < unitsFor(stars)) {
      const at = findPlace(60)
      if (at) {
        clock.current.police = 0
        add({ kind: 'police', paint: VEHICLES.police.paints[0]!, x: at.x, y: at.y, z: at.z, yaw: at.yaw, role: 'police' })
      }
    }
    // ---- Roadblocks: from three stars on, two patrol cars across the street ahead ----
    c.block += dt
    const facing = drive.car.yaw
    let blocks = 0
    for (const v of fleet.live.values()) {
      if (!v.siren || v.role !== 'parked') continue
      blocks++
      if (stars === 0) v.siren = false
      else if (!v.deployed && Math.hypot(v.x - px, v.z - pz) < 48) {
        v.deployed = true
        const [x, z] = toWorld(v.spec.door.side + 0.9, 0, { x: v.x, z: v.z, yaw: v.car.yaw })
        combat.spawns.push({ x, z, yaw: Math.atan2(px - x, pz - z), shirt: COP_SHIRT, cop: true, start: 'fight', vx: 0, vz: 0 })
      }
    }
    if (stars >= 3 && drive.driving && Math.abs(drive.car.speed) > 9 && c.block > BLOCK_EVERY && blocks === 0 && fleet.streets) {
      const ahead = [...placesOn(fleet.streets, px, pz, 85, 190)].filter((p) => {
        const d = Math.hypot(p.x - px, p.z - pz)
        return ((p.x - px) * Math.sin(facing) + (p.z - pz) * Math.cos(facing)) / d > 0.88 && !p.y && clearOf(p.x, p.z, 7) && unseen(camera, p.x, p.z)
      })
      const at = ahead[Math.floor(Math.random() * ahead.length)]
      if (at) {
        c.block = 0
        for (const k of [-0.6, 4.6]) add({ kind: 'police', paint: VEHICLES.police.paints[0]!, x: at.x + Math.cos(at.yaw) * k, z: at.z - Math.sin(at.yaw) * k, yaw: at.yaw + Math.PI / 2 + (k > 0 ? 0.25 : -0.25), role: 'parked', block: true })
      } else c.block = BLOCK_EVERY - 1.5
    }
    coolDown(dt, copCarNear || combat.copsNear > 0)

    // ---- Busted: knocked out with stars, or boxed in by a patrol while in a car ----
    const P = combat.player
    const busted = (): void => {
      clearWanted()
      holster()
      gun.rounds = 0 // they keep the cartridges
      combat.banner = { text: 'TE AGARRÓ LA POLICÍA', until: performance.now() + 3800 }
      for (const v of [...fleet.live.values()]) if (v.role === 'police' && v.id !== boarding.carId) remove(v.id)
    }
    if (stars > 0 && P.downT >= 0) busted()
    if (stars > 0 && drive.driving && Math.abs(drive.car.speed) < 1.5) {
      let boxed = false
      for (const v of fleet.live.values()) if (v.role === 'police' && v.occupant === 'cop' && Math.hypot(v.x - drive.car.x, v.z - drive.car.z) < 7.5) boxed = true
      clock.current.bust = boxed ? clock.current.bust + dt : 0
      if (clock.current.bust > BUST_TIME) {
        clock.current.bust = 0
        forceOut()
        P.downT = 0
        P.punchT = -1
        busted()
      }
    } else clock.current.bust = 0

    // ---- HUD (only on change) ----
    const near = boarding.phase === 'none' && !fly.on && nearestEnterable(px, pz) !== null
    const kmh = Math.round(Math.abs(drive.car.speed) * 3.6)
    const h = hud.current
    const mine = drive.driving ? playerCar() : null
    const health = mine ? Math.ceil(mine.condition.health / 50) / 20 : 1
    const afloat = !!mine && mine.flood.draft > AFLOAT
    if (near !== h.near || drive.driving !== h.driving || kmh !== h.kmh || health !== h.health || afloat !== h.afloat) {
      hud.current = { near, driving: drive.driving, kmh, health, afloat }
      useVehicleHud.getState().set({ nearCar: near, driving: drive.driving, kmh, health, afloat, bike: !!mine?.spec.bike })
    }
  })

  return (
    <>
      {entries.map((e) => (
        <Vehicle key={e.id} entry={e} patrol={patrol} />
      ))}
      {gpu.kit && (
        <group visible={false} position-y={-60}>
          {SAMPLES.map((kind) => (
            <Sample key={kind} kind={kind} />
          ))}
        </group>
      )}
      <PlayerAtWheel />
      <PlayerHeadlights />
      <SirenLights />
    </>
  )
}
