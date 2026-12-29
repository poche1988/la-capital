import './game/realWorld/reliefWarp'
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
import { boarding, fleet } from './game/vehicle/fleet'
import { wanted } from './game/police/wanted'
import { PlayerController } from './game/player/PlayerController'
import { locomotionDebug, playerRig } from './game/player/rig'
import { timeOfDay } from './game/timeOfDay'
import { useQualitySettings } from './game/quality/quality'
import { gpu } from './game/gpu/registry'
import { FpsProbe } from './game/stats/FpsProbe'
import { generateNeighborhood } from './game/world/neighborhoodData'
import { NpcCrowd } from './game/npc/NpcCrowd'
import { Neighborhood } from './game/world/Neighborhood'
import { Pause } from './game/Pause'
import { GameMenu } from './ui/GameMenu'
import { Hud } from './ui/Hud'
import { SocialLife } from './game/social/SocialLife'
import { DogPack } from './game/dogs/DogPack'
import { dogs } from './game/dogs/dogs'
import { RealCrowd } from './game/realWorld/RealCrowd'
import { useCast } from './game/player/cast'
import { startPoint, usePlace } from './game/place'
import { ShaderGate, shaderGate } from './game/ShaderGate'
import { reliefAt } from './world/relief'
import { gun } from './game/combat/gun'
import { Gunfire } from './game/combat/Gunfire'
import { Graffiti } from './game/combat/Graffiti'
import { LoadProgress } from './ui/LoadProgress'
import { useCover } from './ui/cover'
import { Minimap } from './ui/Minimap'
import { TouchControls } from './ui/TouchControls'
import { StreetFights } from './game/combat/StreetFights'
import { Blood } from './game/combat/Blood'
import { useRadio } from './game/audio/radio'
import { Acoustics } from './game/audio/Acoustics'
import { Soundscape } from './game/audio/Soundscape'
import { findClearSpot, findRoadNear, findStreetSpawn, type RoadSpot } from './game/realWorld/chunkStore'
import { VehicleFleet } from './game/vehicle/VehicleFleet'
import { TyreFx } from './game/vehicle/TyreFx'
import { BlastFx } from './game/vehicle/BlastFx'
import { RampsAndWorkshops } from './game/world/RampsAndWorkshops'
import { TrafficLights } from './game/world/TrafficLights'
import { PetrolStations } from './game/world/PetrolStations'
import { BarsAndFood } from './game/world/BarsAndFood'
import { BikeStations } from './game/world/BikeStations'
import { Paramotor } from './game/fly/Paramotor'
import { fly } from './game/fly/fly'
import { WaterFx } from './game/realWorld/WaterFx'
import { waterAt } from './game/realWorld/waterField'
import { swim } from './game/player/swim'
import { harm } from './game/vehicle/condition'
import type { WorldIndex } from './game/realWorld/types'
import { RealWorld } from './game/realWorld/RealWorld'
import { useWorldIndex } from './game/realWorld/useWorldIndex'
import type { ChunkData } from './game/realWorld/types'

const WORLD_SEED = 1810
/** ?map=demo shows the procedural Phase 1 block; the default is the generated Rosario map. */
const DEMO_MAP = new URLSearchParams(window.location.search).get('map') === 'demo'

// Dev-only hook so automated screenshots can teleport the player.
if (import.meta.env.DEV) (window as unknown as { __lc: unknown }).__lc = { playerRig, cameraRig, locomotionDebug, timeOfDay, combat, input, drive, fleet, boarding, wanted, gun, cast: useCast, reliefAt, waterAt, swim, harm, fly, radio: useRadio }

function InputBinding() {
  const gl = useThree((s) => s.gl)
  const canvas = gl.domElement
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign((window as unknown as { __lc: object }).__lc, { scene, camera, gl, dogs })
  }, [scene, camera, gl])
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

function RosarioScene({ index, spawn }: { index: WorldIndex; spawn: [number, number, number] }) {
  const [chunks, setChunks] = useState<ChunkData[]>([])
  const [road, setRoad] = useState<RoadSpot | null>(null)
  useEffect(() => {
    let current = true
    void findRoadNear(index, spawn[0], spawn[2]).then((r) => {
      if (current) setRoad(r)
    })
    return () => {
      current = false
    }
  }, [index, spawn])
  return (
    <>
      <Physics gravity={[0, 0, 0]}>
        <RealWorld index={index} onChunks={setChunks} />
        <PlayerController spawn={spawn} />
        {road && <VehicleFleet index={index} home={road} spawn={spawn} />}
        <TyreFx />
        <BlastFx />
        <RampsAndWorkshops />
        <BikeStations />
        <TrafficLights />
        <PetrolStations />
        <BarsAndFood />
        <Paramotor />
        <StreetFights />
        <Graffiti />
        <FollowCamera />
        <DogPack chunks={chunks} />
        <RealCrowd chunks={chunks} stadiums={index.stadiums} seed={WORLD_SEED} />
        <SocialLife chunks={chunks} />
        <Acoustics />
      </Physics>
      <Blood />
      <Gunfire />
      <WaterFx />
    </>
  )
}

export function App() {
  const quality = useQualitySettings()
  const { index, failed } = useWorldIndex(!DEMO_MAP)
  const [spawn, setSpawn] = useState<[number, number, number] | null>(null)
  const place = usePlace((s) => s.place)
  useEffect(() => {
    if (!index || DEMO_MAP) return
    let current = true
    const at = startPoint(index, place)
    const spot = (place ? findClearSpot : findStreetSpawn)(index, at.x, at.z)
    void spot.then((p) => {
      if (current) setSpawn([p.x, 3, p.z])
    })
    return () => {
      current = false
    }
  }, [index, place])
  useEffect(() => {
    // Neither has a city to wait for.
    if (!DEMO_MAP && !failed) return
    shaderGate.open = true
    useCover.setState({ phase: 'gone' })
  }, [failed])
  const dpr = Math.min(quality.maxDpr, window.devicePixelRatio)

  if (failed && !DEMO_MAP) {
    return (
      <main className="boot" role="alert">
        <strong>La Capital</strong>
        <span>No pudimos cargar el mapa de Rosario.</span>
        <button type="button" onClick={() => window.location.reload()}>Reintentar</button>
        <a href="?map=demo">Jugar en el barrio de prueba</a>
      </main>
    )
  }

  const ready = DEMO_MAP || (index && spawn)
  return (
    <>
      {!DEMO_MAP && <LoadProgress hasMap={index !== null} hasSpawn={spawn !== null} />}
      {/* three turns its default, soft shadows, into these at the first draw, and then every shader compiles again. */}
      {ready && <Canvas shadows="percentage" dpr={dpr} camera={{ fov: 60, near: 0.1, far: 600 }} gl={gpu.kit ? (gpu.kit.createRenderer as never) : undefined}>
        <ShaderGate />
        <Atmosphere />
        <Rain />
        {DEMO_MAP ? <DemoScene /> : index && spawn && <RosarioScene index={index} spawn={spawn} />}
        <Effects />
        <InputBinding />
        <Pause />
        <Soundscape />
        <FpsProbe />
      </Canvas>}
      {ready && <Hud />}
      {ready && isTouchDevice && <TouchControls />}
      {!DEMO_MAP && index && <Minimap index={index} />}
      {ready && <GameMenu />}
    </>
  )
}
