import { Canvas, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { useEffect, useMemo, useState } from 'react'
import { Atmosphere } from './game/Atmosphere'
import { Rain } from './game/weather/Rain'
import { Effects } from './game/Effects'
import { FollowCamera } from './game/camera/FollowCamera'
import { attachInput, cameraRig, input, isTouchDevice } from './game/input/input'
import { combat } from './game/combat/combat'
import { drive } from './game/vehicle/vehicleStore'
import { PlayerController } from './game/player/PlayerController'
import { locomotionDebug, playerRig } from './game/player/rig'
import { timeOfDay } from './game/timeOfDay'
import { useQualitySettings } from './game/quality/quality'
import { gpu } from './game/gpu/registry'
import { FpsProbe } from './game/stats/FpsProbe'
import { generateNeighborhood } from './game/world/neighborhoodData'
import { NpcCrowd } from './game/npc/NpcCrowd'
import { Neighborhood } from './game/world/Neighborhood'
import { Hud } from './ui/Hud'
import { RealCrowd } from './game/realWorld/RealCrowd'
import { Minimap } from './ui/Minimap'
import { TouchControls } from './ui/TouchControls'
import { StreetFights } from './game/combat/StreetFights'
import { Blood } from './game/combat/Blood'
import { Soundscape } from './game/audio/Soundscape'
import { findRoadNear, findStreetSpawn, type RoadSpot } from './game/realWorld/chunkStore'
import { buildPath, laneOffset, sampleAt } from './game/vehicle/pathFollow'
import { DrivableCar } from './game/vehicle/DrivableCar'
import { TyreFx } from './game/vehicle/TyreFx'
import { TrafficCar } from './game/vehicle/TrafficCar'
import type { WorldIndex } from './game/realWorld/types'
import { RealWorld } from './game/realWorld/RealWorld'
import { useWorldIndex } from './game/realWorld/useWorldIndex'
import type { ChunkData } from './game/realWorld/types'

const WORLD_SEED = 1810
/** ?map=demo shows the procedural Phase 1 block; the default is the generated Rosario map. */
const DEMO_MAP = new URLSearchParams(window.location.search).get('map') === 'demo'

// Dev-only hook so automated screenshots can teleport the player.
if (import.meta.env.DEV) (window as unknown as { __lc: unknown }).__lc = { playerRig, cameraRig, locomotionDebug, timeOfDay, combat, input, drive }

function InputBinding() {
  const canvas = useThree((s) => s.gl.domElement)
  useEffect(() => attachInput(canvas), [canvas])
  return null
}

function DemoScene() {
  const world = useMemo(() => generateNeighborhood(WORLD_SEED), [])
  return (
    <>
      <Physics gravity={[0, 0, 0]}>
        <Neighborhood data={world} />
        <PlayerController spawn={world.spawn} />
        <FollowCamera />
      </Physics>
      <NpcCrowd data={world} total={400} seed={WORLD_SEED} />
    </>
  )
}

function parkedCarSpot(road: RoadSpot, spawn: readonly number[]): { x: number; z: number; yaw: number } {
  const path = buildPath(road.points)
  // Nearest point on the centreline to the spawn, sampled every 2 m.
  let best = 0
  let bestD = Infinity
  for (let d = 0; d <= path.length; d += 2) {
    const s = sampleAt(path, d)
    const dist = Math.hypot(s.x - (spawn[0] ?? 0), s.z - (spawn[2] ?? 0))
    if (dist < bestD) [best, bestD] = [d, dist]
  }
  const s = sampleAt(path, Math.min(path.length, best + 8))
  const p = laneOffset(s, 2.2)
  return { x: p.x, z: p.z, yaw: s.yaw }
}

/** Spawn on the street just south of the first stadium that has a club, so the ground is in view. */
function RosarioScene({ index, spawn }: { index: WorldIndex; spawn: [number, number, number] }) {
  const [chunks, setChunks] = useState<ChunkData[]>([])
  const [road, setRoad] = useState<RoadSpot | null>(null)
  useEffect(() => {
    void findRoadNear(index, spawn[0], spawn[2]).then(setRoad)
  }, [index, spawn])
  // Parked car a few metres from the spawn, in the lane, and one ambient car on the same street.
  const parked = road ? parkedCarSpot(road, spawn) : null
  return (
    <>
      <Physics gravity={[0, 0, 0]}>
        <RealWorld index={index} onChunks={setChunks} />
        <PlayerController spawn={spawn} />
        {parked && <DrivableCar x={parked.x} z={parked.z} yaw={parked.yaw} />}
        {parked && <TyreFx />}
        {road && <TrafficCar points={road.points} start={road.vertex * 10} />}
        <StreetFights />
        <FollowCamera />
      </Physics>
      <Blood />
      <RealCrowd chunks={chunks} stadiums={index.stadiums} seed={WORLD_SEED} />
    </>
  )
}

export function App() {
  const quality = useQualitySettings()
  const { index, failed } = useWorldIndex(!DEMO_MAP)
  const [spawn, setSpawn] = useState<[number, number, number] | null>(null)
  useEffect(() => {
    if (!index || DEMO_MAP) return
    const home = index.stadiums.find((s) => s.id === 'w462624889') ?? index.stadiums[0]
    void findStreetSpawn(index, home?.x ?? 0, (home?.z ?? 0) + 90).then((p) => setSpawn([p.x, 3, p.z]))
  }, [index])
  const dpr = Math.min(quality.maxDpr, window.devicePixelRatio)

  if (!DEMO_MAP && !spawn) {
    return (
      <main className="city-loading" role="status">
        <strong>La Capital</strong>
        {failed ? (
          <>
            <span>No pudimos cargar el mapa de Rosario.</span>
            <button type="button" onClick={() => window.location.reload()}>Reintentar</button>
            <a href="?map=demo">Jugar en el barrio de prueba</a>
          </>
        ) : <span>Cargando Rosario…</span>}
      </main>
    )
  }

  return (
    <>
      <Canvas shadows dpr={dpr} camera={{ fov: 60, near: 0.1, far: 600 }} gl={gpu.kit ? (gpu.kit.createRenderer as never) : undefined}>
        <Atmosphere />
        <Rain />
        {DEMO_MAP ? <DemoScene /> : index && spawn && <RosarioScene index={index} spawn={spawn} />}
        <Effects />
        <InputBinding />
        <Soundscape />
        <FpsProbe />
      </Canvas>
      <Hud />
      {isTouchDevice && <TouchControls />}
      {!DEMO_MAP && index && <Minimap index={index} />}
    </>
  )
}
