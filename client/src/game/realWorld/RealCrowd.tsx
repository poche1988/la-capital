import { StreetGeometry } from '../StreetKit'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, Object3D, type InstancedMesh } from 'three'
import type { Faction } from '../npc/population'
import { createRng, pick, range, deriveSeed } from '../world/rng'
import { pingPong } from './paths'
import { isPedestrianRoute } from './pedestrianRoutes'
import { STADIUM_CLUB } from './stadiums'
import type { ChunkData, StadiumInfo } from './types'

const MAX_NPCS = 700
const SIDEWALK_OFFSET = 1.2
/** Assumption (see docs/GAME_DESIGN.md): fans cluster near their ground; elsewhere few citizens wear colours. */
const FAN_SHARE_NEAR_STADIUM = 0.6
const FAN_SHARE_ELSEWHERE = 0.1
const NEAR_STADIUM = 220
const AWAY_FAN_SHARE = 0.12

const SKIN = ['#f1c9a5', '#d9a47a', '#b9805a', '#8d5a3b', '#e8b890'] as const
const SHIRTS = ['#e8e2d0', '#6f8fa3', '#c9b26a', '#7ea17a', '#b87a8a', '#d9d9d9', '#5a6a7a', '#c8884a'] as const
const PANTS = ['#3d4a5c', '#2f2f35', '#5a4a3a', '#6a6f78'] as const
const LOOK: Record<Exclude<Faction, 'neutral'>, { shirt: string; legs: string }> = {
  fiebre: { shirt: '#c8222a', legs: '#161616' },
  guerreros: { shirt: '#2a4fa8', legs: '#e0b72a' },
}

interface Walker {
  readonly id: string
  readonly points: readonly number[]
  readonly speed: number
  readonly offset: number
  readonly side: 1 | -1
  readonly shirt: string
  readonly legs: string
  readonly skin: string
  readonly height: number
}

function walkersForChunk(chunk: ChunkData, stadiums: readonly StadiumInfo[], seed: number): Walker[] {
  const roads = chunk.roads.filter(isPedestrianRoute)
  if (roads.length === 0) return []
  const rng = createRng(deriveSeed(seed, chunk.cx * 7919 + chunk.cz * 104729 + 17))
  const centre = { x: (chunk.cx + 0.5) * 250, z: (chunk.cz + 0.5) * 250 }
  let nearest: StadiumInfo | undefined
  let nearestDist = Infinity
  for (const s of stadiums) {
    const d = Math.hypot(s.x - centre.x, s.z - centre.z)
    if (STADIUM_CLUB[s.id] && d < nearestDist) [nearest, nearestDist] = [s, d]
  }
  const fanShare = nearestDist < NEAR_STADIUM ? FAN_SHARE_NEAR_STADIUM : FAN_SHARE_ELSEWHERE
  const count = Math.min(14, 2 + Math.floor(chunk.buildings.length / 2))
  const out: Walker[] = []
  for (let i = 0; i < count; i++) {
    const road = roads[Math.floor(rng() * roads.length)] ?? roads[0]
    if (!road) continue
    let look: { shirt: string; legs: string } = { shirt: pick(rng, SHIRTS), legs: pick(rng, PANTS) }
    if (nearest && rng() < fanShare) {
      const home = STADIUM_CLUB[nearest.id] ?? 'fiebre'
      const club = rng() < AWAY_FAN_SHARE ? (home === 'fiebre' ? 'guerreros' : 'fiebre') : home
      look = LOOK[club]
    }
    out.push({
      id: `${chunk.id}#${i}`,
      points: road.points,
      speed: range(rng, 1.1, 1.8),
      offset: range(rng, 0, 600),
      side: rng() < 0.5 ? 1 : -1,
      ...look,
      skin: pick(rng, SKIN),
      height: range(rng, 0.92, 1.08),
    })
  }
  return out
}

const dummy = new Object3D()
const tint = new Color()

/** Pedestrians pacing the roads of the loaded chunks; colours cluster around the two stadiums. */
export function RealCrowd({ chunks, stadiums, seed }: { chunks: readonly ChunkData[]; stadiums: readonly StadiumInfo[]; seed: number }) {
  const walkers = useMemo(() => chunks.flatMap((c) => walkersForChunk(c, stadiums, seed)).slice(0, MAX_NPCS), [chunks, stadiums, seed])
  const legs = useRef<InstancedMesh>(null)
  const torso = useRef<InstancedMesh>(null)
  const head = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    walkers.forEach((w, i) => {
      legs.current?.setColorAt(i, tint.set(w.legs))
      torso.current?.setColorAt(i, tint.set(w.shirt))
      head.current?.setColorAt(i, tint.set(w.skin))
    })
    for (const mesh of [legs, torso, head]) {
      if (!mesh.current) continue
      mesh.current.count = walkers.length
      if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
    }
  }, [walkers])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    walkers.forEach((w, i) => {
      const s = w.offset + t * w.speed
      const p = pingPong(w.points, s, SIDEWALK_OFFSET * w.side)
      const bob = Math.abs(Math.sin(t * w.speed * 3.2 + w.offset)) * 0.06
      const place = (mesh: InstancedMesh | null, dy: number, sx: number, sy: number, sz: number): void => {
        if (!mesh) return
        dummy.position.set(p.x, 0.15 + bob + dy * w.height, p.z)
        dummy.rotation.set(0, p.heading, 0)
        dummy.scale.set(sx, sy * w.height, sz)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      place(legs.current, 0.45, 1, 1, 1)
      place(torso.current, 1.19, 1, 1, 1)
      place(head.current, 1.59, 1, 1, 1)
    })
    for (const mesh of [legs, torso, head]) if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={legs} args={[undefined, undefined, MAX_NPCS]} castShadow frustumCulled={false}>
        <StreetGeometry name="Denim" />
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={torso} args={[undefined, undefined, MAX_NPCS]} castShadow frustumCulled={false}>
        <StreetGeometry name="Jacket" />
        <meshLambertMaterial vertexColors />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, MAX_NPCS]} castShadow frustumCulled={false}>
        <StreetGeometry name="Citizen" />
        <meshLambertMaterial vertexColors />
      </instancedMesh>
    </>
  )
}
