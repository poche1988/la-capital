import { useCastHumans, useHumans, walkerMaterial } from '../player/humans'
import { streetPeople } from '../vehicle/yield'
import { playerRig } from '../player/rig'
import { reliefAt } from '../../world/relief'
import { useQualitySettings } from '../quality/quality'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { Color, Object3D, InstancedMesh, Frustum, Matrix4, Sphere, type Mesh, type MeshStandardMaterial, type BufferGeometry } from 'three'
import { KIT } from '../player/clubKit'
import { combat, type Club, type NearbyPed } from '../combat/combat'
import { createRng, pick, range, deriveSeed } from '../world/rng'
import { clubZone, thugShare, dangerAt } from './barrios'
import { pingPong } from './paths'
import { localSidewalk, stablePopulation } from './crowdTiles'
import { footprintIndex } from './streetFurniture'
import { streetIndex, walks } from './pedestrianRoutes'
import { STADIUM_CLUB } from './stadiums'
import type { ChunkData, StadiumInfo } from './types'

const MAX_NPCS = 1200
/** Assumption (see docs/GAME_DESIGN.md): fans cluster near their ground, colour the zone of their
 * club and are seen here and there in the rest of the city. */
const FAN_SHARE_NEAR_STADIUM = 0.6
const FAN_SHARE_ELSEWHERE = 0.12
const FAN_SHARE_ZONE = 0.3
/** Supporters in a hooded top instead of the shirt. */
const HOODS = 0.3
const NEAR_STADIUM = 220
const AWAY_FAN_SHARE = 0.12

const SKIN = ['#f1c9a5', '#d9a47a', '#b9805a', '#8d5a3b', '#e8b890'] as const
const SHIRTS = ['#e8e2d0', '#6f8fa3', '#c9b26a', '#7ea17a', '#b87a8a', '#d9d9d9', '#5a6a7a', '#c8884a'] as const
const PANTS = ['#3d4a5c', '#2f2f35', '#5a4a3a', '#6a6f78'] as const

interface Walker {
  readonly id: string
  readonly points: readonly number[]
  readonly speed: number
  readonly offset: number
  readonly female: boolean
  readonly build: number
  readonly shirt: string
  readonly legs: string
  readonly skin: string
  readonly height: number
  readonly club: Club | null
  readonly thug: boolean
}

function walkersForChunk(chunk: ChunkData, stadiums: readonly StadiumInfo[], seed: number, clear: (x:number,z:number)=>boolean): Walker[] {
  const roads = walks(chunk.roads,localSidewalk(chunk,clear))
  if (roads.length === 0) return []
  const rng = createRng(deriveSeed(seed, chunk.cx * 7919 + chunk.cz * 104729 + 17))
  const centre = { x: (chunk.cx + 0.5) * 250, z: (chunk.cz + 0.5) * 250 }
  let nearest: StadiumInfo | undefined
  let nearestDist = Infinity
  for (const s of stadiums) {
    const d = Math.hypot(s.x - centre.x, s.z - centre.z)
    if (STADIUM_CLUB[s.id] && d < nearestDist) [nearest, nearestDist] = [s, d]
  }
  const fanShare = nearestDist < NEAR_STADIUM ? FAN_SHARE_NEAR_STADIUM : 0
  // Separate dice, so the rest of the crowd stays as it was.
  const trouble = createRng(deriveSeed(seed, chunk.cx * 6151 + chunk.cz * 3079 + 5))
  const count = Math.min(46, 14 + Math.floor(chunk.buildings.length / 2), roads.length * 3)
  const out: Walker[] = []
  for (let i = 0; i < count; i++) {
    const j = i % roads.length
    if (!j) {
      for (let k=roads.length-1;k>0;k--) {
        const ix=Math.floor(rng()*(k+1))
        const tmp=roads[k]!
        roads[k]=roads[ix]!
        roads[ix]=tmp
      }
    }
    const road = roads[j]
    if (!road) continue
    let look: { shirt: string; legs: string } = { shirt: pick(rng, SHIRTS), legs: pick(rng, PANTS) }
    let club: Club | null = null
    const turf = clubZone(road[0]!, road[1]!)
    if (rng() < (fanShare || FAN_SHARE_ELSEWHERE + FAN_SHARE_ZONE * turf.strength)) {
      const home = (fanShare && nearest && STADIUM_CLUB[nearest.id]) || turf.club
      const visitors = fanShare ? AWAY_FAN_SHARE : 0.5 - 0.46 * turf.strength
      club = rng() < visitors ? (home === 'fiebre' ? 'guerreros' : 'fiebre') : home
      look = { shirt: trouble() < HOODS ? KIT[club].hood : KIT[club].shirt, legs: '#161616' }
    }
    const female = rng() < .5
    const thug = !female && !club && trouble() < thugShare(dangerAt(road[0]!, road[1]!))
    if (thug) look = { shirt: '#1b1b1f', legs: '#2c3a52' }
    out.push({
      id: `${chunk.id}#${i}`,
      points: road,
      speed: range(rng, 1.1, 1.8),
      offset: range(rng, 0, 600),
      female,
      thug,
      build: range(rng, .86, 1.23),
      ...look,
      skin: pick(rng, SKIN),
      height: range(rng, 0.92, 1.08),
      club,
    })
  }
  return out
}

const second = import.meta.env.BASE_URL + 'park/stride_female.glb'
useGLTF.preload(second, false, true)
const strideUrl = import.meta.env.BASE_URL + 'park/stride.glb'
useGLTF.preload(strideUrl, false, true)
const strideLength = 1.45
const dummy = new Object3D()
/** Walkers within this distance of the player can be punched, run over or start a brawl. */
const NEARBY = 50
const nearbyPool: NearbyPed[] = []

/** Writes walker `i` of this frame into the shared nearby list, reusing records to avoid per-frame garbage. */
function publish(i: number, w: Walker, x: number, z: number, heading: number, phase: number): void {
  const rec = (nearbyPool[i] ??= { id: '', x: 0, z: 0, heading: 0, phase: 0, scale: 1, shirt: '', club: null })
  rec.id = w.id
  rec.x = x
  rec.z = z
  rec.heading = heading
  rec.phase = phase
  rec.female = w.female
  rec.build = w.build
  rec.scale = 0.93 * w.height
  rec.shirt = w.shirt
  rec.club = w.club
  rec.thug = w.thug
  combat.nearby[i] = rec
}
const tint = new Color()
const view = new Frustum()
const clip = new Matrix4()
const bounds = new Sphere()
bounds.radius = 2.5

/** Pedestrians pacing the roads of the loaded chunks; colours cluster around the two stadiums. */
export function RealCrowd({
  chunks,
  stadiums,
  seed,
}: {
  chunks: readonly ChunkData[]
  stadiums: readonly StadiumInfo[]
  seed: number
}) {
  const { fogFar } = useQualitySettings()
  const size = fogFar <= 160 ? 2 : fogFar <= 200 ? 4 : 6
  const men = useHumans(size, true)
  const women = useHumans(size, true, true)
  const thugs = useCastHumans('thug', 2)
  const population = useMemo(() => {
    const keep = stablePopulation<Walker>()
    return (c: ChunkData, clear: (x:number,z:number)=>boolean) =>
      keep(c, () => walkersForChunk(c, stadiums, seed, clear))
  }, [stadiums, seed])
  const walkers = useMemo(
    () => {
      const streets = new Map(chunks.flatMap(c=>c.roads).map(r=>[r.id,r]))
      const offRoad = streetIndex([...streets.values()])
      const occupied = footprintIndex(chunks.flatMap(c=>c.buildings))
      const clear = (x:number,z:number)=>offRoad(x,z) && !occupied(x,z)
      return chunks.flatMap(c=>population(c, clear)).slice(0, MAX_NPCS)
    },
    [chunks, population],
  )
  const male = useGLTF(strideUrl, false, true)
  const female = useGLTF(second, false, true)
  const batches = useMemo(() => [male, female].flatMap(({ nodes }) => {
    const material = walkerMaterial((nodes.Stride0 as Mesh<BufferGeometry, MeshStandardMaterial>).material)
    return Array.from({ length: 8 }, (_, i) => {
      const batch = new InstancedMesh((nodes['Stride' + i] as Mesh).geometry, material, MAX_NPCS)
      batch.frustumCulled = false
      batch.castShadow = true
      batch.count = 0
      batch.setColorAt(0, tint)
      return batch
    })
  }), [male, female])
  useDisposeOnUnmount(batches, (list) => {
    list[0]?.material.dispose()
    list[8]?.material.dispose()
    list.forEach((batch) => batch.dispose())
  })

  useFrame(({ clock, camera }) => {
    view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    let usedM = 0, usedF = 0, usedT = 0, trafficCount = 0
    let near = 0
    const now = performance.now()
    for (const batch of batches) batch.count = 0
    for (const w of walkers) {
      // Walkers taken over by the fight system (or knocked out) are drawn there until they may return.
      const away = combat.removed.get(w.id)
      if (away !== undefined && away > now) continue
      const s = w.offset + clock.elapsedTime * w.speed
      const p = pingPong(w.points, s, 0)
      const distance = Math.hypot(playerRig.position.x - p.x, playerRig.position.z - p.z)
      if (away !== undefined) {
        bounds.center.set(p.x, 1 + reliefAt(p.x, p.z), p.z)
        if (distance < 50 || (distance < 180 && view.intersectsSphere(bounds))) continue
        combat.removed.delete(w.id)
      }
      if (distance > (fogFar <= 160 ? 235 : 475)) continue
      const record = (streetPeople[trafficCount++] ??= { x:0,z:0 })
      record.x=p.x
      record.z=p.z
      if (distance < NEARBY) publish(near++, w, p.x, p.z, p.heading, (s / strideLength) % 1)
      // Keep nearby offscreen shadow casters, skip distant walkers outside the view.
      bounds.center.set(p.x, 1 + reliefAt(p.x, p.z), p.z)
      if (distance > 32 && !view.intersectsSphere(bounds)) continue
      const phase = (s / strideLength) % 1
      const thug = w.thug && distance < 45 ? thugs[usedT] : undefined
      if (thug) {
        usedT++
        thug.walk(p.x, p.z, p.heading, 0.93 * w.height, w.shirt, phase)
        continue
      }
      const person = distance < 26 ? (w.female ? women[usedF] : men[usedM]) : undefined
      if (person) {
        if (w.female) usedF++
        else usedM++
        person.walk(p.x, p.z, p.heading, 0.93 * w.height, w.shirt, phase)
        person.model.scale.x *= w.build
        person.model.scale.z *= w.build
        continue
      }
      const batch = batches[(w.female ? 8 : 0) + Math.round(phase * 8) % 8]!
      dummy.position.set(p.x, 0.07, p.z)
      dummy.rotation.y = p.heading
      dummy.scale.set(w.build, 1, w.build).multiplyScalar(0.93 * w.height)
      dummy.updateMatrix()
      batch.setMatrixAt(batch.count, dummy.matrix)
      batch.setColorAt(batch.count++, tint.set(w.shirt))
    }
    combat.nearby.length = near
    streetPeople.length = trafficCount
    for (let i = usedM; i < men.length; i++) men[i]!.hide()
    for (let i = usedT; i < thugs.length; i++) thugs[i]!.hide()
    for (let i = usedF; i < women.length; i++) women[i]!.hide()
    for (const batch of batches) {
      batch.visible = batch.count > 0
      if (!batch.visible) continue
      batch.instanceMatrix.needsUpdate = true
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    }
  })

  return (
    <>
      {[...men, ...women, ...thugs].map((p) => (
        <primitive key={p.model.uuid} object={p.model} />
      ))}
      {batches.map((batch) => (
        <primitive key={batch.uuid} object={batch} />
      ))}
    </>
  )
}
