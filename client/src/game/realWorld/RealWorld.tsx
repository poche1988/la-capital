import { LampBeams } from './LampBeams'
import { galvanizedSteel } from './steel'
import { StreetSolids, type Post } from './StreetSolids'
import { parkChunk } from './parkRules'
import { applyRules, cleared, landmarksIn, landmarkTrees } from './landmarkRules'
import { Landmark } from './Landmarks'
import { Park } from './Park'
import { Forest } from './Forest'
import { SPECIES } from './forestLod'
import { Gigante } from './GiganteStadium'
import { GIGANTE_ID, GIGANTE_PITCH } from './gigante'
import { COLOSO_ID } from './coloso'
import { Coloso } from './ColosoStadium'
import { Frontages } from './Frontages'
import { CuboidCollider, RigidBody, TrimeshCollider, useRapier } from '@react-three/rapier'
import { Suspense, memo, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { nightGlows } from '../timeOfDay'
import { requestChunkBuild } from './chunkBuilder'
import { toBufferGeometry, type BuiltChunk, type Exclusion } from './chunkBuild'
import { installCityGround } from './cityGround'
import { Bridges } from './Bridges'
import { underBridge } from './bridgeData'
import { levelDepth } from './levelDepth'
import { glowTexture, waterMaterial } from './water'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { Instances } from '../world/Instances'
import { makeTriplanarMaterial } from './triplanar'
import { fetchChunk, loadedChunks } from './chunkStore'
import { keepClear } from '../world/spots'
import { nearDock } from '../world/stations'
import { buildAreas } from './areas'
import { drape } from './drape'
import { CityFloor } from './CityFloor'
import { registerDetail } from './flightRange'
import { relief, reliefStep } from '../../world/relief'
import { buildTrees } from './trees'
import { type MeshData } from './mesh'
import { facadeMaterial } from './facades'
import { muralMaterial } from './murals'
import { planted } from '../social/gatherings'
import { villaProps } from './villaProps'
import { buildFurniture } from './streetFurniture'
import { stadiumExclusions, stadiumModel, type Sign } from './stadiums'
import type { ChunkData, WorldIndex } from './types'

const CHECK_INTERVAL_MS = 500

/** Sector the city on screen is centred on; the loading screen waits for it to be the player's. */
export const streamed = { cx: NaN, cz: NaN }

function toGeometry(data: MeshData, onGround = true): BufferGeometry {
  const g = new BufferGeometry()
  const [positions, colors] = onGround && relief() ? drape({ arrays: [data.positions, data.colors], sizes: [3, 3] }, reliefStep) : [data.positions, data.colors]
  g.setAttribute('position', new BufferAttribute(positions!, 3))
  g.setAttribute('color', new BufferAttribute(colors!, 3))
  if (data.lifts) g.setAttribute('aLift', new BufferAttribute(data.lifts, 1))
  g.computeVertexNormals()
  return g
}

/** Shared PBR materials for the chunk meshes (created once, reused by every chunk). */
const materials = {
  grass: makeTriplanarMaterial({ name: 'lawn', tileSize: 3.2, brightness: 1.45, normalStrength: 0.8, vertexColors: true }),
  dirt: makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 6.5, brightness: 0.95, normalStrength: 1, vertexColors: true }),
  ground: makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 5, brightness: 0.42, normalStrength: 0.7 }),
  get facade() {
    return facadeMaterial()
  },
  roof: makeTriplanarMaterial({ name: 'brick_wall_001', tileSize: 1.6, brightness: 3.4, vertexColors: true, level: true }),
  deck: makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 3.4, brightness: 1.1, normalStrength: 0.35, vertexColors: true, level: true }),
  sheet: makeTriplanarMaterial({ name: 'corrugated_iron_02', tileSize: 2.4, brightness: 1.9, vertexColors: true, level: true }),
  asphalt: makeTriplanarMaterial({ name: 'asphalt_02', tileSize: 4.4, brightness: 1.17, roughness: 0.76, normalStrength: 0.42, vertexColors: true, reflect: 0.22 }),
  sidewalk: makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 2.5, brightness: 1.6, normalStrength: 0.65, vertexColors: true }),
}

/** Lamp heads brighten and light pools appear as night falls (driven by the time-of-day clock, no React state). */
// The bare ground hides what is beyond a crest, and gives way to every surface laid on it.
materials.ground.polygonOffset = true
materials.ground.defines = { ...materials.ground.defines, RELIEF_GROUND: '' }
materials.ground.polygonOffsetFactor = 1.5
materials.ground.polygonOffsetUnits = 60
const steel = galvanizedSteel()
const lampHead = new MeshStandardMaterial({ emissive: '#ffd08a', emissiveIntensity: 0.6, roughness: 0.4 })
const lampPool = new MeshBasicMaterial({ map: glowTexture(), color: '#ffc477', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
nightGlows.push({ target: lampHead as unknown as Record<string, unknown>, prop: 'emissiveIntensity', base: 0.5, gain: 6 }, { target: lampPool as unknown as Record<string, unknown>, prop: 'opacity', base: 0, gain: 0.5 })

for (const [mat, f] of [[materials.dirt, -0.5], [materials.grass, -1], [materials.sidewalk, -2], [materials.asphalt, -3]] as const) {
  mat.side = 2
  mat.polygonOffset = true
  mat.polygonOffsetFactor = f
  mat.polygonOffsetUnits = f
}

const ChunkMesh = memo(function ChunkMesh({ chunk, exclusions, chunkSize, boundary }: { chunk: ChunkData; exclusions: readonly Exclusion[]; chunkSize: number; boundary?: readonly number[] }) {
  // Built in a Web Worker; until it arrives the chunk simply isn't drawn (the ground and roads of neighbours stay).
  const [built, setBuilt] = useState<ReturnType<typeof wrap> | null>(null)
  useLayoutEffect(() => built ? registerDetail(chunk.id) : undefined, [built, chunk.id])
  useEffect(() => {
    let alive = true
    let made: ReturnType<typeof wrap> | null = null
    const roads = new Map(chunk.roads.map(r=>[r.id,r]))
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const other = loadedChunks.get((chunk.cx+i)+'_'+(chunk.cz+j))
      if(other) for(const road of applyRules(other).roads) if(!roads.has(road.id)) roads.set(road.id,road)
    }
    const drawn = { ...chunk, roads: chunk.roads.filter((r) => !r.hidden) }
    void requestChunkBuild(drawn, { chunkSize, exclusions, adjacentRoads:[...roads.values()].filter((r) => !r.hidden || r.mall), ...(boundary ? { boundary } : {}) }).then((b) => {
      if (!alive) return
      made = wrap(b)
      setBuilt(made)
    })
    return () => {
      alive = false
      if (made) for (const g of [made.facades, made.roofs, made.decks, made.roads, made.paint, made.sidewalk, made.murals, made.sheets]) g.dispose()
    }
  }, [chunk, exclusions, chunkSize, boundary])
  if (!built) return null
  const hasBuildings = built.collider.vertices.length > 0
  return (
    <>
      {hasBuildings && (
        <>
          <Frontages details={built.details} balconies={built.balconies} shops={built.shops} />
          <mesh geometry={built.facades} material={materials.facade} customDepthMaterial={levelDepth} castShadow receiveShadow />
          <mesh geometry={built.roofs} material={materials.roof} customDepthMaterial={levelDepth} castShadow receiveShadow />
          {built.sheets.getAttribute('position').count > 0 && <mesh geometry={built.sheets} material={materials.sheet} customDepthMaterial={levelDepth} castShadow receiveShadow />}
          <mesh geometry={built.decks} material={materials.deck} customDepthMaterial={levelDepth} castShadow receiveShadow />
        </>
      )}
      {built.murals.index!.count > 0 && <mesh geometry={built.murals} material={muralMaterial()} receiveShadow />}
      <mesh geometry={built.sidewalk} material={materials.sidewalk} receiveShadow />
      <mesh geometry={built.roads} material={materials.asphalt} receiveShadow />
      <mesh geometry={built.paint} material={paintMaterial} receiveShadow />
      {hasBuildings && (
        <RigidBody type="fixed" colliders={false}>
          <TrimeshCollider args={[built.collider.vertices, built.collider.indices]} />
        </RigidBody>
      )}
    </>
  )
})

// City block interiors: worn earth and paving, well below the brightness of the sidewalks.
materials.ground.color.set('#989a8e')

const paintMaterial = makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 1.8, brightness: 1.65, normalStrength: .4, vertexColors: true })
Object.assign(paintMaterial, { side: 2, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })

function wrap(b: BuiltChunk) {
  return {
    balconies: b.balconies,
    details: b.details,
    shops: b.shops,
    facades: toBufferGeometry(b.facades),
    roofs: toBufferGeometry(b.roofs),
    decks: toBufferGeometry(b.decks),
    sheets: toBufferGeometry(b.sheets),
    roads: toBufferGeometry(b.roads),
    paint: toBufferGeometry(b.paint),
    sidewalk: toBufferGeometry(b.sidewalk),
    murals: toBufferGeometry(b.murals),
    collider: b.collider,
  }
}

/** Parks, grass, water and trees for the loaded chunks. */
function Terrain({ chunks, chunkSize }: { chunks: readonly ChunkData[]; chunkSize: number }) {
  const built = useMemo(() => {
    const areas = new Map<string, ChunkData['areas'][number]>()
    for (const c of chunks) for (const a of c.areas) areas.set(a.id, a)
    // The Gigante brings its own turf; the surveyed pitch would cover its lines when seen from the stands.
    const list = [...areas.values()].filter((a) => !a.id.startsWith(GIGANTE_PITCH))
    const trees = buildTrees(chunks, chunkSize)
    const furniture = { ...buildFurniture(chunks) }
    // Landmarks bring their own trees, lamps and benches: nothing generated stands on their grounds.
    const open = (i: { position: readonly number[] }) => !cleared(i.position[0]!, i.position[2]!) && !underBridge(i.position[0]!, i.position[2]!) && !keepClear(i.position[0]!, i.position[2]!) && !nearDock(i.position[0]!, i.position[2]!)
    for (const kind of ['poles', 'arms', 'heads', 'pools', 'benches', 'trunks'] as const) furniture[kind] = furniture[kind].filter(open)
    furniture.benches = [...furniture.benches, ...villaProps(chunks)]
    const planted = landmarkTrees(chunks)
    const posts = [...trees.trunks.filter(open),...furniture.trunks,...furniture.poles].map(({position,scale}): Post=>
      [position[0],position[2],Math.max(.11,scale[0]/2),scale[1]])
    for (const t of planted) posts.push([t.x, t.z, t.species === SPECIES.palm ? 0.3 : 0.24, 3.2])
    const forest = [...[...trees.forest, ...furniture.forest].filter((t) => !cleared(t.x, t.z) && !underBridge(t.x, t.z) && !keepClear(t.x, t.z)), ...planted]
    return { land: toGeometry(buildAreas(list, false)), dirt: toGeometry(buildAreas(list, false, 'dirt')), water: toGeometry(buildAreas(list, true), false), forest, furniture, posts }
  }, [chunks, chunkSize])
  useEffect(() => {
    planted.posts = built.posts
  }, [built])
  useDisposeOnUnmount(built, (b) => [b.land, b.water, b.dirt].forEach((g) => g.dispose()))
  return (
    <>
      <mesh geometry={built.land} receiveShadow>
        <primitive object={materials.grass} attach="material" />
      </mesh>
      {built.dirt.getAttribute('position').count > 0 && <mesh geometry={built.dirt} material={materials.dirt} receiveShadow />}
      <mesh geometry={built.water} material={waterMaterial(false, true)} receiveShadow />
      <StreetSolids posts={built.posts} />
      <Forest trees={built.forest} />
      <Instances items={built.furniture.poles} castShadow>
        <cylinderGeometry args={[0.5, 0.6, 1, 8]} />
        <meshStandardMaterial roughness={0.88} metalness={0.78} roughnessMap={steel} metalnessMap={steel} bumpMap={steel} bumpScale={0.002} />
      </Instances>
      <Instances items={built.furniture.arms} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.88} metalness={0.78} roughnessMap={steel} metalnessMap={steel} bumpMap={steel} bumpScale={0.002} />
      </Instances>
      <LampBeams heads={built.furniture.heads} />
      <Instances items={built.furniture.heads}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={lampHead} attach="material" />
      </Instances>
      <Instances items={built.furniture.pools}>
        <planeGeometry args={[1, 1]} />
        <primitive object={lampPool} attach="material" />
      </Instances>
      <Instances items={built.furniture.benches} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.8} />
      </Instances>
    </>
  )
}

/** Paints a sign's lettering on a transparent canvas: spread = evenly spaced glyphs, otherwise one stretched line. */
function signTexture(sign: Sign): CanvasTexture {
  const ppm = 48
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(2048, Math.round(sign.width * ppm))
  canvas.height = Math.min(2048, Math.round(sign.height * ppm))
  const g = canvas.getContext('2d')
  if (g) {
    g.fillStyle = sign.color
    g.textBaseline = 'alphabetic'
    g.textAlign = 'center'
    const family = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif'
    if (sign.spread) {
      const chars = [...sign.text]
      const size = canvas.height / 0.74
      g.font = `900 ${size}px ${family}`
      chars.forEach((ch, i) => {
        const w = g.measureText(ch).width
        const slot = canvas.width / chars.length
        g.save()
        g.translate(slot * (i + 0.5), canvas.height * 0.98)
        g.scale(Math.min(1, (slot * 0.85) / w), 1)
        g.fillText(ch, 0, 0)
        g.restore()
      })
    } else {
      g.font = `700 ${canvas.height / 0.74}px ${family}`
      const w = g.measureText(sign.text).width
      g.save()
      g.translate(canvas.width / 2, canvas.height * 0.98)
      g.scale(Math.min(1.6, (canvas.width * 0.96) / w), 1)
      g.fillText(sign.text, 0, 0)
      g.restore()
    }
  }
  const t = new CanvasTexture(canvas)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

function SignBoard({ sign }: { sign: Sign }) {
  const texture = useMemo(() => signTexture(sign), [sign])
  useDisposeOnUnmount(texture, (t) => t.dispose())
  return (
    <mesh position={[...sign.position]} rotation={[-sign.tilt, sign.yaw, 0, 'YXZ']} renderOrder={2}>
      <planeGeometry args={[sign.width, sign.height]} />
      <meshStandardMaterial map={texture} transparent alphaTest={0.4} roughness={0.9} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}

function Stadiums({ index }: { index: WorldIndex }) {
  const models = useMemo(() => index.stadiums.filter(s => s.id !== 'w80117689').map(stadiumModel), [index])
  const solids = useMemo(() => models.flatMap((m) => m.solids), [models])
  const flats = useMemo(() => models.flatMap((m) => m.flats), [models])
  const turf = useMemo(() => models.flatMap((m) => m.turf), [models])
  const concrete = useMemo(() => makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 3, brightness: 1.9, normalStrength: 1.2 }), [])
  const grassMat = useMemo(() => makeTriplanarMaterial({ name: 'aerial_grass_rock', tileSize: 2.2, brightness: 2.9, normalStrength: 1.4 }), [])
  const paving = useMemo(() => makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 4, brightness: 1.8 }), [])
  const colliders = useMemo(() => models.flatMap((m) => m.colliders), [models])
  return (
    <>
      <Instances items={flats} receiveShadow>
        <boxGeometry />
        <primitive object={paving} attach="material" />
      </Instances>
      <Instances items={turf} receiveShadow>
        <boxGeometry />
        <primitive object={grassMat} attach="material" />
      </Instances>
      <Instances items={solids} castShadow receiveShadow>
        <boxGeometry />
        <primitive object={concrete} attach="material" />
      </Instances>
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((c, i) => (
          <CuboidCollider key={i} args={[...c.halfExtents]} position={[...c.position]} rotation={[0, c.yaw, 0]} />
        ))}
      </RigidBody>
    </>
  )
}

/** Streams the generated Rosario chunks around the player. Loaded chunk data is reported through onChunks. */
export function RealWorld({ index, onChunks }: { index: WorldIndex; onChunks?: (chunks: ChunkData[]) => void }) {
  const { world, rapier } = useRapier()
  useLayoutEffect(() => installCityGround(world, rapier), [world, rapier])
  const available = useMemo(() => new Set(index.chunks.map((c) => c.id)), [index])
  const [chunks, setChunks] = useState<ChunkData[]>([])
  const [centre, setCentre] = useState(streamed)
  // After the sectors' own effects, so their builds have been asked for by now.
  useEffect(() => {
    Object.assign(streamed, centre)
  }, [centre])
  const { chunkRadius } = useQualitySettings()
  const exclusions = useMemo(() => stadiumExclusions(index.stadiums), [index])

  useEffect(() => {
    let current: string | null = null
    const refresh = () => {
      const cx = Math.floor(playerRig.position.x / index.chunkSize)
      const cz = Math.floor(playerRig.position.z / index.chunkSize)
      const key = `${cx}_${cz}`
      if (current === key) return
      current = key
      const ids: string[] = []
      for (let dx = -chunkRadius; dx <= chunkRadius; dx++)
        for (let dz = -chunkRadius; dz <= chunkRadius; dz++) {
          const id = `${cx + dx}_${cz + dz}`
          if (available.has(id)) ids.push(id)
        }
      void Promise.all(ids.map(fetchChunk)).then((loaded) => {
        if (current !== key) return
        const next = loaded.filter((c): c is ChunkData => c !== null)
        const mapped = next.map(applyRules)
        setChunks(mapped)
        onChunks?.(mapped)
        setCentre({ cx, cz })
      })
    }
    refresh()
    const timer = window.setInterval(refresh, CHECK_INTERVAL_MS)
    return () => {
      current = null
      window.clearInterval(timer)
    }
  }, [available, chunkRadius, index.chunkSize, onChunks])

  const gigante = index.stadiums.find((s) => s.id === GIGANTE_ID)
  const coloso = index.stadiums.find((s) => s.id === COLOSO_ID)
  const near = (s: { x: number; z: number }): boolean => chunks.some((c) => c.cx === Math.floor(s.x / index.chunkSize) && c.cz === Math.floor(s.z / index.chunkSize))
  return (
    <>
      <CityFloor chunks={chunks} material={materials.ground} />
      <Stadiums index={index} />
      {gigante && near(gigante) && <Gigante info={gigante} />}
      {coloso && near(coloso) && <Coloso info={coloso} />}
      {chunks.some(parkChunk) && <Suspense fallback={null}>
        <Park />
        <SignBoard sign={{position:[-2619.04,4.05,881.12],yaw:.766,tilt:0,width:10,height:.85,text:'CAFÉ  DEL  MUELLE',spread:false,color:'#ffe9bd'}}/>
      </Suspense>}
      {landmarksIn(chunks).map((l) => (
        <Suspense key={l.id} fallback={null}>
          <Landmark info={l} />
        </Suspense>
      ))}
      <Bridges chunks={chunks} />
      <Terrain chunks={chunks} chunkSize={index.chunkSize} />
      {chunks.map((c) => (
        <ChunkMesh key={c.id} chunk={c} exclusions={exclusions} chunkSize={index.chunkSize} {...(index.boundary ? { boundary: index.boundary } : {})} />
      ))}
    </>
  )
}
