import { clipRing, ringArea, round1 } from './geom.ts'
import type { Area, Building, Landmark, ParsedWorld, Road, Tree } from './osm.ts'

export const CHUNK_SIZE = 250
/** Roads within this distance of a chunk are copied into it, so client-side infill can avoid them. */
export const ROAD_MARGIN = 40

export interface Chunk {
  readonly id: string
  /** Chunk grid coordinates; the chunk covers x in [cx*250, cx*250+250), z likewise. */
  readonly cx: number
  readonly cz: number
  readonly buildings: Building[]
  readonly roads: Road[]
  readonly landmarks: Landmark[]
  readonly areas: Area[]
  readonly trees: Tree[]
}

const AROUND: readonly [number, number][] = [[0, 0], [ROAD_MARGIN, 0], [-ROAD_MARGIN, 0], [0, ROAD_MARGIN], [0, -ROAD_MARGIN]]

export const chunkKey = (cx: number, cz: number): string => `${cx}_${cz}`

export function chunkOf(x: number, z: number): [number, number] {
  return [Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)]
}

function centroid(points: readonly number[]): [number, number] {
  let x = 0
  let z = 0
  const n = points.length / 2
  for (let i = 0; i < n; i++) {
    x += points[i * 2] ?? 0
    z += points[i * 2 + 1] ?? 0
  }
  return [x / n, z / n]
}

/**
 * Buckets features into chunks. A building/landmark belongs to the chunk of its centroid. A road is copied into every
 * chunk its polyline touches (a vertex lies in it, or a segment crosses it), so each chunk is self-contained.
 */
export function chunkWorld(world: ParsedWorld): Map<string, Chunk> {
  const chunks = new Map<string, Chunk>()
  const get = (cx: number, cz: number): Chunk => {
    const key = chunkKey(cx, cz)
    let c = chunks.get(key)
    if (!c) {
      c = { id: key, cx, cz, buildings: [], roads: [], landmarks: [], areas: [], trees: [] }
      chunks.set(key, c)
    }
    return c
  }
  for (const b of world.buildings) get(...chunkOf(...centroid(b.footprint))).buildings.push(b)
  for (const l of world.landmarks) get(...chunkOf(...centroid(l.footprint))).landmarks.push(l)
  for (const t of world.trees) get(...chunkOf(t.x, t.z)).trees.push(t)
  for (const a of world.areas) {
    // Areas are copied into every chunk their bounding box overlaps (the client draws each once, by id).
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i + 1 < a.ring.length; i += 2) {
      const [x, z] = [a.ring[i] ?? 0, a.ring[i + 1] ?? 0]
      ;[x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)]
    }
    const [c0x, c0z] = chunkOf(x0, z0)
    const [c1x, c1z] = chunkOf(x1, z1)
    // Clipped to each chunk so a huge polygon (the Paraná) is split into chunk-sized pieces with unique ids.
    for (let cx = c0x; cx <= c1x; cx++)
      for (let cz = c0z; cz <= c1z; cz++) {
        const x = cx * CHUNK_SIZE
        const z = cz * CHUNK_SIZE
        const whole = x0 >= x && x1 <= x + CHUNK_SIZE && z0 >= z && z1 <= z + CHUNK_SIZE
        const ring = whole ? a.ring : clipRing(a.ring, x, z, x + CHUNK_SIZE, z + CHUNK_SIZE)
        if (ring.length < 6 || ringArea(ring) < 1) continue
        get(cx, cz).areas.push(whole ? a : { ...a, id: `${a.id}@${cx}_${cz}`, ring: round1(ring) })
      }
  }
  for (const r of world.roads) {
    const touched = new Set<string>()
    const n = r.points.length / 2
    for (let i = 0; i < n; i++) {
      const x = r.points[i * 2] ?? 0
      const z = r.points[i * 2 + 1] ?? 0
      for (const [ox, oz] of AROUND) touched.add(chunkKey(...chunkOf(x + ox, z + oz)))
      if (i + 1 < n) {
        // Sample along the segment so long segments also register the chunks they cross.
        const x2 = r.points[i * 2 + 2] ?? x
        const z2 = r.points[i * 2 + 3] ?? z
        const steps = Math.ceil(Math.hypot(x2 - x, z2 - z) / (CHUNK_SIZE / 4))
        for (let s = 1; s < steps; s++) for (const [ox, oz] of AROUND) touched.add(chunkKey(...chunkOf(x + ((x2 - x) * s) / steps + ox, z + ((z2 - z) * s) / steps + oz)))
      }
    }
    for (const key of touched) {
      const [cx, cz] = key.split('_').map(Number) as [number, number]
      get(cx, cz).roads.push(r)
    }
  }
  return chunks
}
