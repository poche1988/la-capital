import { CuboidCollider, RigidBody, TrimeshCollider, useRapier } from '@react-three/rapier'
import { memo, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { nightGlows } from '../timeOfDay'
import { requestChunkBuild } from './chunkBuilder'
import { toBufferGeometry, type BuiltChunk, type Exclusion } from './chunkBuild'
import { installCityGround } from './cityGround'
import { glowTexture, waterMaterial } from './water'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { Instances } from '../world/Instances'
import { makeTriplanarMaterial } from './triplanar'
import { fetchChunk } from './chunkStore'
import { buildAreas, GRASS_TILE } from './areas'
import { buildTrees } from './trees'
import { type MeshData } from './mesh'
import { facadeMaterial } from './facades'
import { buildFurniture } from './streetFurniture'
import { stadiumExclusions, stadiumModel, type Sign } from './stadiums'
import type { ChunkData, WorldIndex } from './types'

const CHECK_INTERVAL_MS = 500

/** Grey speckle texture, tinted by vertex colours / material colour; makes flat grass read as turf. */
function makeGrassTexture(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#d6d6d6'
    ctx.fillRect(0, 0, size, size)
    let seed = 12345
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(rnd() * 105)
      ctx.fillStyle = `rgba(${v},${v},${v},0.55)`
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 3)
    }
  }
  const t = new CanvasTexture(canvas)
  t.wrapS = t.wrapT = RepeatWrapping
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}



function toGeometry(data: MeshData & { uvs?: Float32Array; bays?: Float32Array }): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(data.positions, 3))
  g.setAttribute('color', new BufferAttribute(data.colors, 3))
  if (data.uvs) g.setAttribute('uv', new BufferAttribute(data.uvs, 2))
  if (data.bays) g.setAttribute('aBay', new BufferAttribute(data.bays, 1))
  g.computeVertexNormals()
  return g
}


/** Shared PBR materials for the chunk meshes (created once, reused by every chunk). */
const materials = {
  get facade() {
    return facadeMaterial()
  },
  roof: makeTriplanarMaterial({ name: 'brick_wall_001', tileSize: 1.6, brightness: 3.4, vertexColors: true }),
  asphalt: makeTriplanarMaterial({ name: 'asphalt_02', tileSize: 3.5, brightness: 1.9, vertexColors: true }),
  sidewalk: makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 2.5, brightness: 1.7, vertexColors: true }),
}

/** Lamp heads brighten and light pools appear as night falls (driven by the time-of-day clock, no React state). */
const lampHead = new MeshStandardMaterial({ emissive: '#ffd08a', emissiveIntensity: 0.6, roughness: 0.4 })
const lampPool = new MeshBasicMaterial({ map: glowTexture(), color: '#ffc477', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
nightGlows.push({ target: lampHead as unknown as Record<string, unknown>, prop: 'emissiveIntensity', base: 0.5, gain: 6 }, { target: lampPool as unknown as Record<string, unknown>, prop: 'opacity', base: 0, gain: 0.5 })

for (const [mat, f] of [[materials.sidewalk, -2], [materials.asphalt, -3]] as const) {
  mat.side = 2
  mat.polygonOffset = true
  mat.polygonOffsetFactor = f
  mat.polygonOffsetUnits = f
}

const ChunkMesh = memo(function ChunkMesh({ chunk, exclusions, chunkSize, boundary }: { chunk: ChunkData; exclusions: readonly Exclusion[]; chunkSize: number; boundary?: readonly number[] }) {
  // Built in a Web Worker; until it arrives the chunk simply isn't drawn (the ground and roads of neighbours stay).
  const [built, setBuilt] = useState<ReturnType<typeof wrap> | null>(null)
  useEffect(() => {
    let alive = true
    let made: ReturnType<typeof wrap> | null = null
    void requestChunkBuild(chunk, { chunkSize, exclusions, ...(boundary ? { boundary } : {}) }).then((b) => {
      if (!alive) return
      made = wrap(b)
      setBuilt(made)
    })
    return () => {
      alive = false
      if (made) for (const g of [made.facades, made.roofs, made.roads, made.paint, made.sidewalk]) g.dispose()
    }
  }, [chunk, exclusions, chunkSize, boundary])
  if (!built) return null
  const hasBuildings = built.collider.vertices.length > 0
  return (
    <>
      {hasBuildings && (
        <>
          <mesh geometry={built.facades} material={materials.facade} castShadow receiveShadow />
          <mesh geometry={built.roofs} material={materials.roof} castShadow receiveShadow />
        </>
      )}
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

const paintMaterial = new MeshLambertMaterial({ vertexColors: true, side: 2, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })

function wrap(b: BuiltChunk) {
  return {
    facades: toBufferGeometry(b.facades),
    roofs: toBufferGeometry(b.roofs),
    roads: toBufferGeometry(b.roads),
    paint: toBufferGeometry(b.paint),
    sidewalk: toBufferGeometry(b.sidewalk),
    collider: b.collider,
  }
}

/** Parks, grass, water and trees for the loaded chunks. */
function Terrain({ chunks, chunkSize, grass }: { chunks: readonly ChunkData[]; chunkSize: number; grass: CanvasTexture }) {
  const built = useMemo(() => {
    const areas = new Map<string, ChunkData['areas'][number]>()
    for (const c of chunks) for (const a of c.areas) areas.set(a.id, a)
    const list = [...areas.values()]
    return { land: toGeometry(buildAreas(list, false)), water: toGeometry(buildAreas(list, true)), trees: buildTrees(chunks, chunkSize), furniture: buildFurniture(chunks) }
  }, [chunks, chunkSize])
  useEffect(() => () => [built.land, built.water].forEach((g) => g.dispose()), [built])
  return (
    <>
      <mesh geometry={built.land} receiveShadow>
        <meshLambertMaterial vertexColors side={2} map={grass} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh geometry={built.water} material={waterMaterial()} receiveShadow />
      <Instances items={built.trees.trunks} castShadow>
        <cylinderGeometry args={[0.5, 0.6, 1, 6]} />
        <meshLambertMaterial />
      </Instances>
      <Instances items={built.trees.crowns} castShadow>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshLambertMaterial flatShading />
      </Instances>
      <Instances items={built.trees.cones} castShadow>
        <coneGeometry args={[0.5, 1, 7]} />
        <meshLambertMaterial flatShading />
      </Instances>
      <Instances items={built.furniture.poles} castShadow>
        <cylinderGeometry args={[0.5, 0.6, 1, 8]} />
        <meshStandardMaterial roughness={0.6} metalness={0.5} />
      </Instances>
      <Instances items={built.furniture.arms} castShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.6} metalness={0.5} />
      </Instances>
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
      <Instances items={built.furniture.trunks} castShadow>
        <cylinderGeometry args={[0.5, 0.6, 1, 6]} />
        <meshLambertMaterial />
      </Instances>
      <Instances items={built.furniture.crowns} castShadow>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshLambertMaterial flatShading />
      </Instances>
      <Instances items={built.furniture.cones} castShadow>
        <coneGeometry args={[0.5, 1, 7]} />
        <meshLambertMaterial flatShading />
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
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={[...sign.position]} rotation={[-sign.tilt, sign.yaw, 0, 'YXZ']} renderOrder={2}>
      <planeGeometry args={[sign.width, sign.height]} />
      <meshStandardMaterial map={texture} transparent alphaTest={0.4} roughness={0.9} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}

function Stadiums({ index }: { index: WorldIndex }) {
  const models = useMemo(() => index.stadiums.map(stadiumModel), [index])
  const solids = useMemo(() => models.flatMap((m) => m.solids), [models])
  const flats = useMemo(() => models.flatMap((m) => m.flats), [models])
  const turf = useMemo(() => models.flatMap((m) => m.turf), [models])
  const concrete = useMemo(() => makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 3, brightness: 1.9, normalStrength: 1.2 }), [])
  const grassMat = useMemo(() => makeTriplanarMaterial({ name: 'aerial_grass_rock', tileSize: 2.2, brightness: 2.9, normalStrength: 1.4 }), [])
  const paving = useMemo(() => makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 4, brightness: 1.8 }), [])
  const colliders = useMemo(() => models.flatMap((m) => m.colliders), [models])
  const signs = useMemo(() => models.flatMap((m) => m.signs), [models])
  const green = useMemo(() => {
    const all = models.flatMap((m) => (m.surround ? [m.surround] : []))
    return {
      trunks: all.flatMap((v) => v.trunks),
      crowns: all.flatMap((v) => v.crowns),
      cones: all.flatMap((v) => v.cones),
      palmTrunks: all.flatMap((v) => v.palmTrunks),
      fronds: all.flatMap((v) => v.fronds),
    }
  }, [models])
  return (
    <>
      <Instances items={green.trunks} castShadow>
        <cylinderGeometry args={[0.5, 0.6, 1, 6]} />
        <meshLambertMaterial />
      </Instances>
      <Instances items={green.palmTrunks} castShadow>
        <cylinderGeometry args={[0.4, 0.55, 1, 6]} />
        <meshLambertMaterial />
      </Instances>
      <Instances items={green.crowns} castShadow>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshLambertMaterial flatShading />
      </Instances>
      <Instances items={green.cones} castShadow>
        <coneGeometry args={[0.5, 1, 7]} />
        <meshLambertMaterial flatShading />
      </Instances>
      <Instances items={green.fronds} castShadow>
        <boxGeometry />
        <meshLambertMaterial side={2} />
      </Instances>
      {signs.map((s, i) => (
        <SignBoard key={i} sign={s} />
      ))}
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
  const { chunkRadius } = useQualitySettings()
  const exclusions = useMemo(() => stadiumExclusions(index.stadiums), [index])
  const grass = useMemo(() => makeGrassTexture(), [])
  /** Visual grass plane covering the whole chunk grid plus a margin. */
  const ground = useMemo(() => {
    const xs = index.chunks.map((c) => c.cx)
    const zs = index.chunks.map((c) => c.cz)
    const [x0, x1] = [Math.min(...xs) * index.chunkSize, (Math.max(...xs) + 1) * index.chunkSize]
    const [z0, z1] = [Math.min(...zs) * index.chunkSize, (Math.max(...zs) + 1) * index.chunkSize]
    const size = Math.max(x1 - x0, z1 - z0) + 4000
    const texture = grass.clone()
    texture.needsUpdate = true
    texture.repeat.set(size / GRASS_TILE, size / GRASS_TILE)
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, size, texture }
  }, [grass, index])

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
        setChunks(next)
        onChunks?.(next)
      })
    }
    refresh()
    const timer = window.setInterval(refresh, CHECK_INTERVAL_MS)
    return () => {
      current = null
      window.clearInterval(timer)
    }
  }, [available, chunkRadius, index.chunkSize, onChunks])

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[ground.cx, -0.02, ground.cz]} receiveShadow>
        <planeGeometry args={[ground.size, ground.size]} />
        <meshLambertMaterial color="#7d8660" map={ground.texture} />
      </mesh>
      <Stadiums index={index} />
      <Terrain chunks={chunks} chunkSize={index.chunkSize} grass={grass} />
      {chunks.map((c) => (
        <ChunkMesh key={c.id} chunk={c} exclusions={exclusions} chunkSize={index.chunkSize} {...(index.boundary ? { boundary: index.boundary } : {})} />
      ))}
    </>
  )
}
