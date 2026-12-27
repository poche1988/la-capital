import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { Object3D, type PointLight, type SpotLight } from 'three'
import { consumeInteract } from '../input/input'
import { useQualitySettings } from '../quality/quality'
import { playerRig } from '../player/rig'
import { combat } from '../combat/combat'
import { nightUniform } from '../timeOfDay'
import { findRoadNear, type RoadSpot } from '../realWorld/chunkStore'
import type { WorldIndex } from '../realWorld/types'
import { clearWanted, coolDown, starsFor, unitsFor, wanted } from '../police/wanted'
import { patrolControls } from '../police/patrol'
import { boarding, COP_SHIRT, fleet, useFleet, type LiveVehicle } from './fleet'
import { interact, forceOut, nearestEnterable, stepBoarding, type Probe } from './boardingLogic'
import { pickPaint, pickTrafficKind, toWorld, VEHICLES } from './kinds'
import { PROWL } from './gang'
import { buildPath, laneOffset, roadPose, sampleAt } from './pathFollow'
import { useVehicleHud, drive } from './vehicleStore'
import { Vehicle } from './Vehicle'
import { PlayerAtWheel } from './VehicleModel'

/** Ambient traffic kept around the player, and how far cars may drift before they are recycled. */
const trafficLane = (road: RoadSpot) => Math.max(0, Math.min(road.width/4,road.width/2-1.12,2.4))
const KEEP_RADIUS = 230
const SPAWN_MIN = 55
const SPAWN_MAX = 120
const POLICE_GONE = 260
/** Seconds stopped beside a patrol car before the player is arrested in their car. */
const BUST_TIME = 2.5
/** Seconds before the first pair of robbers on a motorbike shows up, and between one pair and the next. */
const GANG_FIRST = 40
const GANG_EVERY = 75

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

function clearOf(x: number, z: number, gap: number): boolean {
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
    l.position.set(lx, v.y + v.spec.lampY, lz)
    target.position.set(tx, v.y, tz)
    target.updateMatrixWorld()
    l.intensity = 155 * nightUniform.value ** 2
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
      l.position.set(x, best.y + 1.9, z)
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

/**
 * All vehicles: renders the fleet, runs getting in/out (E), keeps a handful of traffic cars on the streets around the
 * player, sends patrol cars by wanted level, and arrests the player when the police catch them.
 */
export function VehicleFleet({ index, home, spawn }: { index: WorldIndex; home: RoadSpot; spawn: readonly number[] }) {
  const { fogFar } = useQualitySettings()
  const trafficLimit = fogFar <= 160 ? 12 : fogFar <= 200 ? 20 : 28
  const entries = useFleet((s) => s.entries)
  const pending = useRef(false)
  const clock = useRef({ traffic: 0, police: 0, bust: 0, gang: GANG_EVERY - GANG_FIRST })
  const hud = useRef({ near: false, driving: false, kmh: 0 })

  // The player's 4x4 parked by the spawn, and a car driving down the same street.
  useEffect(() => {
    const { add, remove } = useFleet.getState()
    const spot = placeOnRoad(home, spawn[0] ?? 0, (spawn[2] ?? 0) + 0, 2.2)
    const path = buildPath(home.points)
    const ahead = sampleAt(path, Math.min(path.length, spot.distance + 8))
    const parked = laneOffset(ahead, 2.2)
    const jeep = add({ kind: 'baqueano', paint: VEHICLES.baqueano.paints[0]!, x: parked.x, z: parked.z, yaw: parked.yaw, role: 'parked' })
    fleet.playerCarId = jeep
    const kind = pickTrafficKind(Math.random())
    const lane = trafficLane(home)
    const start = spot.distance > 18 ? spot.distance-16 : Math.min(path.length,spot.distance+26)
    const initial = laneOffset(sampleAt(path,start),lane)
    const first = add({ kind, paint: pickPaint(VEHICLES[kind], Math.random()), x: initial.x, z: initial.z, yaw: initial.yaw, role: 'traffic', route: { points: home.points, start, lane, speed: 9 } })
    return () => {
      remove(jeep)
      remove(first)
    }
  }, [home, spawn])

  const patrol = useMemo(
    () => (v: LiveVehicle, dt: number) => {
      const target = drive.driving ? drive.car : playerRig.position
      return patrolControls(v, { x: target.x, z: target.z, driving: drive.driving, calm: starsFor(wanted.heat) === 0 }, dt)
    },
    [],
  )

  const { world, rapier } = useRapier()
  const probe = useMemo<Probe>(() => {
    const still = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS
    return {
      floor(x, z) {
        const hit = world.castRay(new rapier.Ray({ x, y: 1.4, z }, { x: 0, y: -1, z: 0 }), 3, true, still)
        return hit ? 1.4 - hit.timeOfImpact : 0
      },
      blocked(ax, az, bx, bz) {
        const d = Math.hypot(bx - ax, bz - az)
        return d > 0.01 && world.castRay(new rapier.Ray({ x: ax, y: 0.8, z: az }, { x: (bx - ax) / d, y: 0, z: (bz - az) / d }), d, true, still) !== null
      },
    }
  }, [world, rapier])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    const px = playerRig.position.x
    const pz = playerRig.position.z
    const { add, remove } = useFleet.getState()
    const stars = starsFor(wanted.heat)

    if (consumeInteract()) interact(probe)
    stepBoarding(dt, probe)

    // ---- Traffic around the player ----
    clock.current.traffic += dt
    if (clock.current.traffic > .38) {
      clock.current.traffic = 0
      let traffic = 0
      for (const v of fleet.live.values()) {
        const far = Math.hypot(v.x - px, v.z - pz) > (v.role === 'police' ? POLICE_GONE : KEEP_RADIUS)
        if (far && v.occupant !== 'player' && boarding.carId !== v.id) remove(v.id)
        else if (v.role === 'traffic') traffic++
      }
      if (traffic < trafficLimit && !pending.current) {
        const a = Math.random() * Math.PI * 2
        const r = SPAWN_MIN + Math.random() * (SPAWN_MAX - SPAWN_MIN)
        pending.current = true
        void findRoadNear(index, px + Math.sin(a) * r, pz + Math.cos(a) * r, 40)
          .then((road) => {
            if (!road) return
            const lane = trafficLane(road)
            const at = placeOnRoad(road, road.x, road.z, lane)
            if (!clearOf(at.x, at.z, 10) || Math.hypot(at.x-px,at.z-pz)<35) return
            const kind = pickTrafficKind(Math.random())
            add({ kind, paint: pickPaint(VEHICLES[kind], Math.random()), x: at.x, z: at.z, yaw: at.yaw, role: 'traffic', route: { points: road.points, start: at.distance, lane, speed: 7 + Math.random() * 4 } })
          })
          .finally(() => (pending.current = false))
      }
    }

    // ---- Motochorros: one pair at a time, riding down the player's own street towards them ----
    clock.current.gang += dt
    if (clock.current.gang > GANG_EVERY && !pending.current) {
      clock.current.gang = 0
      const about = [...fleet.live.values()].some((v) => v.gang)
      if (!about) {
        pending.current = true
        void findRoadNear(index, px, pz, 60)
          .then((road) => {
            if (!road) return
            const lane = trafficLane(road)
            const here = placeOnRoad(road, px, pz, 0).distance
            const { length } = buildPath(road.points)
            // From whichever end is far enough; the way back of the route runs from length to 2·length.
            const back = 65 + Math.random() * 25
            const start = here - back > 0 ? here - back : here + back < length ? 2 * length - (here + back) : null
            if (start === null) return
            const { x, z, yaw } = roadPose(buildPath(road.points), start, lane)
            if (!clearOf(x, z, 7)) return
            add({ kind: 'moto110', paint: pickPaint(VEHICLES.moto110, Math.random()), x, z, yaw, role: 'traffic', gang: true, route: { points: road.points, start, lane, speed: PROWL } })
          })
          .finally(() => (pending.current = false))
      }
    }
    for (const v of fleet.live.values()) if (v.gang?.fleeing && Math.hypot(v.x - px, v.z - pz) > 95) remove(v.id)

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
      if (stars === 0 && v.occupant === 'cop' && d > 70) remove(v.id)
    }
    clock.current.police += dt
    if (clock.current.police > 2 && patrols < unitsFor(stars) && !pending.current) {
      clock.current.police = 0
      const a = Math.random() * Math.PI * 2
      const r = 70 + Math.random() * 40
      pending.current = true
      void findRoadNear(index, px + Math.sin(a) * r, pz + Math.cos(a) * r, 30)
        .then((road) => {
          if (!road) return
          const at = placeOnRoad(road, road.x, road.z, 0)
          if (!clearOf(at.x, at.z, 10) || Math.hypot(at.x - px, at.z - pz) < 45) return
          add({ kind: 'police', paint: VEHICLES.police.paints[0]!, x: at.x, z: at.z, yaw: Math.atan2(px - at.x, pz - at.z), role: 'police' })
        })
        .finally(() => (pending.current = false))
    }
    coolDown(dt, copCarNear || combat.copsNear > 0)

    // ---- Busted: knocked out with stars, or boxed in by a patrol while in a car ----
    const P = combat.player
    const busted = (): void => {
      clearWanted()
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
    const near = boarding.phase === 'none' && nearestEnterable(px, pz) !== null
    const kmh = Math.round(Math.abs(drive.car.speed) * 3.6)
    const h = hud.current
    if (near !== h.near || drive.driving !== h.driving || kmh !== h.kmh) {
      hud.current = { near, driving: drive.driving, kmh }
      useVehicleHud.getState().set({ nearCar: near, driving: drive.driving, kmh })
    }
  })

  return (
    <>
      {entries.map((e) => (
        <Vehicle key={e.id} entry={e} patrol={patrol} />
      ))}
      <PlayerAtWheel />
      <PlayerHeadlights />
      <SirenLights />
    </>
  )
}
