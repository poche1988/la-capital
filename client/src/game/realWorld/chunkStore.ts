import type { ChunkData, WorldIndex } from './types'
import { worldJson } from './worldSource'

const promises = new Map<string, Promise<ChunkData | null>>()
/** Chunks that have finished loading; read by the minimap. */
export const loadedChunks = new Map<string, ChunkData>()

/** Chunks kept in memory; older ones are dropped (the visible 5x5 set is always well under this). */
const CACHE_LIMIT = 120

function evict(): void {
  while (promises.size > CACHE_LIMIT) {
    const oldest = promises.keys().next().value
    if (oldest === undefined) return
    promises.delete(oldest)
    loadedChunks.delete(oldest)
  }
}

export function fetchChunk(id: string): Promise<ChunkData | null> {
  let p = promises.get(id)
  if (p) {
    // refresh recency
    promises.delete(id)
    promises.set(id, p)
  } else {
    p = worldJson<ChunkData>(`chunks/${id}.json`)
      .catch(() => null)
      .then((c) => {
        if (promises.get(id) !== p) return c
        if (c) loadedChunks.set(id, c)
        else promises.delete(id)
        return c
      })
    promises.set(id, p)
    evict()
  }
  return p
}

/** Whole-city layer for the full-screen map (main roads, water, parks, boundary), whole metres. */
export interface Overview {
  readonly boundary: readonly number[] | null
  readonly roads: readonly { readonly k: string; readonly p: readonly number[] }[]
  readonly water: readonly (readonly number[])[]
  readonly parks: readonly (readonly number[])[]
}

let overviewPromise: Promise<Overview | null> | null = null
export let overview: Overview | null = null

export function fetchOverview(): Promise<Overview | null> {
  overviewPromise ??= worldJson<Overview>('overview.json')
    .catch(() => {
      overviewPromise = null
      return null
    })
    .then((o) => (overview = o))
  return overviewPromise
}

/** Nearest road vertex (excluding footpaths) to a point, searching the 3x3 chunks around it. Falls back to the point. */
export async function findStreetSpawn(index: WorldIndex, x: number, z: number): Promise<{ x: number; z: number }> {
  const cx = Math.floor(x / index.chunkSize)
  const cz = Math.floor(z / index.chunkSize)
  const ids = []
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) ids.push(`${cx + dx}_${cz + dz}`)
  const chunks = (await Promise.all(ids.map(fetchChunk))).filter((c): c is ChunkData => c !== null)
  let best = { x, z }
  let bestDist = Infinity
  for (const c of chunks)
    for (const r of c.roads) {
      if (r.kind === 'footway' || r.kind === 'service') continue
      for (let i = 0; i + 1 < r.points.length; i += 2) {
        const [px, pz] = [r.points[i] ?? 0, r.points[i + 1] ?? 0]
        const d = Math.hypot(px - x, pz - z)
        if (d < bestDist) [best, bestDist] = [{ x: px, z: pz }, d]
      }
    }
  return best
}

export interface RoadSpot {
  readonly width: number
  readonly x: number
  readonly z: number
  /** Whole centreline of the road (flat [x, z, ...]) and the index of the vertex nearest to the query. */
  readonly points: readonly number[]
  readonly vertex: number
}

const roadLength = (pts: readonly number[]): number => {
  let l = 0
  for (let i = 2; i + 1 < pts.length; i += 2) l += Math.hypot((pts[i] ?? 0) - (pts[i - 2] ?? 0), (pts[i + 1] ?? 0) - (pts[i - 1] ?? 0))
  return l
}

/** Nearest vertex of a drivable road at least `minLength` m long, searching the 3x3 chunks around a point. */
export async function findRoadNear(index: WorldIndex, x: number, z: number, minLength = 60): Promise<RoadSpot | null> {
  const cx = Math.floor(x / index.chunkSize)
  const cz = Math.floor(z / index.chunkSize)
  const ids: string[] = []
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) ids.push(`${cx + dx}_${cz + dz}`)
  const chunks = (await Promise.all(ids.map(fetchChunk))).filter((c): c is ChunkData => c !== null)
  let best: RoadSpot | null = null
  let bestDist = Infinity
  for (const c of chunks)
    for (const r of c.roads) {
      if (r.kind === 'footway' || r.kind === 'service' || roadLength(r.points) < minLength) continue
      for (let i = 0; i + 1 < r.points.length; i += 2) {
        const [px, pz] = [r.points[i] ?? 0, r.points[i + 1] ?? 0]
        const d = Math.hypot(px - x, pz - z)
        if (d < bestDist) [best, bestDist] = [{ x: px, z: pz, width: r.width, points: r.points, vertex: i / 2 }, d]
      }
    }
  return best
}
