/**
 * Merges Overture Maps buildings into already generated chunks.
 *
 *   node src/overture.ts <worldDir> <overtureBuilding.json> <outDir>
 *
 * OpenStreetMap stays the primary source: a mapped OSM building always wins. Overture adds the footprints OSM lacks
 * (mostly machine-detected outlines from Microsoft / Google, conflated by Overture), with its measured height or
 * floor count when present. Footprints are dropped where they would sit on a street, on water, on a pitch, or in a
 * park unless OSM itself mapped them. Heights that had to be estimated are flagged `est: 1`, and every building added
 * here carries `src: 'ov'`, so verified and estimated data stay distinguishable. Chunks with Overture coverage are
 * marked so the client stops inventing procedural infill there.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STOREY, zoneLevels } from '../../../client/src/world/urbanZone.ts'
import { CHUNK_SIZE, chunkOf } from './chunks.ts'
import { pointInRing, ringArea, round1, simplify } from './geom.ts'
import { project } from './project.ts'

export interface OvertureFeature {
  readonly id: string
  readonly geometry: { readonly type: string; readonly coordinates: unknown }
  readonly height: number | null
  readonly num_floors: number | null
  readonly class: string | null
  readonly sources: readonly string[]
}

export interface ChunkBuildingOut {
  id: string
  footprint: number[]
  height: number
  kind: string
  src?: 'ov'
  est?: 1
}

interface ChunkRoadIn {
  readonly kind: string
  readonly width: number
  readonly points: readonly number[]
}
interface ChunkAreaIn {
  readonly kind: string
  readonly ring: readonly number[]
}
export interface ChunkIn {
  id: string
  cx: number
  cz: number
  buildings: ChunkBuildingOut[]
  roads: readonly ChunkRoadIn[]
  areas: readonly ChunkAreaIn[]
  overture?: string
  [k: string]: unknown
}

/** Outer rings of a GeoJSON polygon or multipolygon, projected to world metres (open ring, flat [x, z, ...]). */
export function outerRings(geometry: OvertureFeature['geometry']): number[][] {
  const polys = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : []) as number[][][][]
  const out: number[][] = []
  for (const poly of polys) {
    const outer = poly[0]
    if (!outer || outer.length < 4) continue
    const flat: number[] = []
    for (const [lon, lat] of outer.slice(0, -1)) flat.push(...project({ lat: lat ?? 0, lon: lon ?? 0 }))
    const ring = simplify([...flat, flat[0] ?? 0, flat[1] ?? 0], 0.15).slice(0, -2)
    if (ring.length >= 6) out.push(ring)
  }
  return out
}

function bbox(ring: readonly number[]): [number, number, number, number] {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i + 1 < ring.length; i += 2) {
    const [x, z] = [ring[i] ?? 0, ring[i + 1] ?? 0]
    ;[x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)]
  }
  return [x0, z0, x1, z1]
}

/** Up to ~36 points spread inside the ring (grid over its box, kept if inside), plus its vertex mean as fallback. */
export function samples(ring: readonly number[]): [number, number][] {
  const [x0, z0, x1, z1] = bbox(ring)
  const pts: [number, number][] = []
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 6; j++) {
      const [x, z] = [x0 + ((i + 0.5) / 6) * (x1 - x0), z0 + ((j + 0.5) / 6) * (z1 - z0)]
      if (pointInRing(ring, x, z)) pts.push([x, z])
    }
  if (!pts.length) {
    let [sx, sz] = [0, 0]
    for (let i = 0; i + 1 < ring.length; i += 2) [sx, sz] = [sx + (ring[i] ?? 0), sz + (ring[i + 1] ?? 0)]
    pts.push([sx / (ring.length / 2), sz / (ring.length / 2)])
  }
  return pts
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const [dx, dz] = [bx - ax, bz - az]
  const len = dx * dx + dz * dz
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len)) : 0
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}

function onRoad(roads: readonly ChunkRoadIn[], x: number, z: number): boolean {
  for (const r of roads) {
    if (r.kind === 'footway') continue
    const half = r.width / 2
    for (let i = 0; i + 3 < r.points.length; i += 2)
      if (distToSegment(x, z, r.points[i] ?? 0, r.points[i + 1] ?? 0, r.points[i + 2] ?? 0, r.points[i + 3] ?? 0) < half) return true
  }
  return false
}

/** Triangle soup [x0,z0,x1,z1,x2,z2,...] hashed on a 25 m grid. */
export class TriangleIndex {
  private readonly cells = new Map<string, number[]>()
  addAll(coords: readonly number[]): void {
    for (let t = 0; t + 5 < coords.length; t += 6) {
      const tri = coords.slice(t, t + 6) as number[]
      const xs = [tri[0] ?? 0, tri[2] ?? 0, tri[4] ?? 0]
      const zs = [tri[1] ?? 0, tri[3] ?? 0, tri[5] ?? 0]
      for (let i = Math.floor(Math.min(...xs) / 25); i <= Math.floor(Math.max(...xs) / 25); i++)
        for (let j = Math.floor(Math.min(...zs) / 25); j <= Math.floor(Math.max(...zs) / 25); j++) {
          const key = `${i}_${j}`
          const list = this.cells.get(key)
          if (list) list.push(...tri)
          else this.cells.set(key, [...tri])
        }
    }
  }
  covers(x: number, z: number): boolean {
    const list = this.cells.get(`${Math.floor(x / 25)}_${Math.floor(z / 25)}`) ?? []
    for (let t = 0; t + 5 < list.length; t += 6) {
      const [ax, az, bx, bz, cx, cz] = list.slice(t, t + 6) as [number, number, number, number, number, number]
      const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz)
      const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz)
      const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az)
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true
    }
    return false
  }
}

/** Spatial hash of footprints, 50 m cells, for overlap tests across chunk borders. */
class RingIndex {
  private readonly cells = new Map<string, number[][]>()
  add(ring: number[]): void {
    const [x0, z0, x1, z1] = bbox(ring)
    for (let i = Math.floor(x0 / 50); i <= Math.floor(x1 / 50); i++)
      for (let j = Math.floor(z0 / 50); j <= Math.floor(z1 / 50); j++) {
        const key = `${i}_${j}`
        const list = this.cells.get(key)
        if (list) list.push(ring)
        else this.cells.set(key, [ring])
      }
  }
  covers(x: number, z: number): boolean {
    for (const ring of this.cells.get(`${Math.floor(x / 50)}_${Math.floor(z / 50)}`) ?? []) if (pointInRing(ring, x, z)) return true
    return false
  }
}

export interface MergeStats {
  added: number
  duplicate: number
  onStreet: number
  inOpenSpace: number
  tooSmall: number
  outside: number
  measured: number
  floors: number
  estimated: number
}

/**
 * Adds the Overture footprints to the chunks in place. `skip` lists chunk ids left untouched (hand-built overlays).
 * Returns per-reason counts for the report.
 */
export interface MergeOptions {
  /** Chunk ids left untouched. */
  readonly skip?: ReadonlySet<string>
  /** Footprints built elsewhere (hand-made overlays) that count as taken. */
  readonly taken?: readonly number[][]
  /** Extra open ground (park lawns, paths, tracks) where no footprint may land, whatever its source. */
  readonly open?: (x: number, z: number) => boolean
}

export function mergeOverture(chunks: Map<string, ChunkIn>, features: readonly OvertureFeature[], release: string, opts: MergeOptions = {}): MergeStats {
  const skip = opts.skip ?? new Set<string>()
  const stats: MergeStats = { added: 0, duplicate: 0, onStreet: 0, inOpenSpace: 0, tooSmall: 0, outside: 0, measured: 0, floors: 0, estimated: 0 }
  const taken = new RingIndex()
  for (const c of chunks.values()) for (const b of c.buildings) taken.add(b.footprint)
  for (const ring of opts.taken ?? []) taken.add(ring)
  for (const f of features) {
    for (const [k, ring] of outerRings(f.geometry).entries()) {
      const area = ringArea(ring)
      if (area < 12) {
        stats.tooSmall++
        continue
      }
      const pts = samples(ring)
      const [mx, mz] = pts.reduce(([a, b], [x, z]) => [a + x / pts.length, b + z / pts.length], [0, 0])
      const [cx, cz] = chunkOf(mx, mz)
      const chunk = chunks.get(`${cx}_${cz}`)
      if (!chunk || skip.has(chunk.id)) {
        stats.outside++
        continue
      }
      const share = (test: (x: number, z: number) => boolean): number => pts.filter(([x, z]) => test(x, z)).length / pts.length
      if (share((x, z) => taken.covers(x, z)) > 0.2) {
        stats.duplicate++
        continue
      }
      if (share((x, z) => onRoad(chunk.roads, x, z)) > 0.15) {
        stats.onStreet++
        continue
      }
      const fromOsm = f.sources.includes('OpenStreetMap')
      const blocked = chunk.areas.filter((a) => a.kind === 'water' || a.kind === 'pitch' || (!fromOsm && (a.kind === 'park' || a.kind === 'wood' || a.kind === 'grass')))
      if (share((x, z) => blocked.some((a) => pointInRing(a.ring, x, z)) || (opts.open?.(x, z) ?? false)) > 0.3) {
        stats.inOpenSpace++
        continue
      }
      let height = f.height && f.height > 2 ? f.height : 0
      let est = false
      if (height) stats.measured++
      else if (f.num_floors && f.num_floors > 0) {
        height = f.num_floors * STOREY
        stats.floors++
      } else {
        // Same zoning estimate as untagged OSM buildings; small sheds stay single storey.
        height = area < 40 ? STOREY : zoneLevels(mx, mz, f.id) * STOREY
        est = true
        stats.estimated++
      }
      const id = `ov${f.id.replace(/-/g, '').slice(0, 16)}${k ? `_${k}` : ''}`
      chunk.buildings.push({ id, footprint: round1(ring), height: Math.round(height * 10) / 10, kind: f.class ?? 'yes', src: 'ov', ...(est ? { est: 1 as const } : {}) })
      taken.add(ring)
      stats.added++
    }
  }
  for (const c of chunks.values()) if (!skip.has(c.id)) c.overture = release
  return stats
}

async function main(): Promise<void> {
  const [worldDir, overtureFile, outDir] = process.argv.slice(2)
  if (!worldDir || !overtureFile || !outDir) throw new Error('usage: node src/overture.ts <worldDir> <building.json> <outDir>')
  const { release, features } = JSON.parse(readFileSync(overtureFile, 'utf8')) as { release: string; features: OvertureFeature[] }
  const chunkDir = join(worldDir, 'chunks')
  const chunks = new Map<string, ChunkIn>()
  for (const name of readdirSync(chunkDir)) if (name.endsWith('.json')) {
    const c = JSON.parse(readFileSync(join(chunkDir, name), 'utf8')) as ChunkIn
    chunks.set(c.id, c)
  }
  // Parque Independencia is rebuilt by tools/worldgen/park.py: its buildings count as taken and its lawns, lake,
  // paths and tracks are open ground, so only real buildings around (not inside) the park are added.
  const layoutFile = join(dirname(fileURLToPath(import.meta.url)), '../../../client/public/park/layout.json')
  const layout = existsSync(layoutFile) ? (JSON.parse(readFileSync(layoutFile, 'utf8')) as { layers: Record<string, number[]>; footprints?: number[][] }) : null
  const triangles = new TriangleIndex()
  for (const [name, coords] of Object.entries(layout?.layers ?? {})) if (name !== 'fence') triangles.addAll(coords)
  const zoneFile = join(dirname(fileURLToPath(import.meta.url)), '../cache/park/zone.json')
  const zone = existsSync(zoneFile) ? (JSON.parse(readFileSync(zoneFile, 'utf8')) as number[][]) : []
  if (!zone.length) console.warn('No cache/park/zone.json: run park.py first, or Overture footprints may land inside the park')
  const stats = mergeOverture(chunks, features, release, {
    taken: layout?.footprints ?? [],
    open: (x, z) => triangles.covers(x, z) || zone.some((ring) => pointInRing(ring, x, z)),
  })
  mkdirSync(join(outDir, 'chunks'), { recursive: true })
  for (const c of chunks.values()) writeFileSync(join(outDir, 'chunks', `${c.id}.json`), JSON.stringify(c))
  const index = JSON.parse(readFileSync(join(worldDir, 'index.json'), 'utf8')) as { chunks: { id: string; buildings: number }[]; sources?: unknown }
  for (const e of index.chunks) e.buildings = chunks.get(e.id)?.buildings.length ?? e.buildings
  index.sources = { osm: 'OpenStreetMap (ODbL)', overture: `Overture Maps ${release} buildings (ODbL)` }
  writeFileSync(join(outDir, 'index.json'), JSON.stringify(index))
  for (const f of ['overview.json']) if (existsSync(join(worldDir, f))) copyFileSync(join(worldDir, f), join(outDir, f))
  writeFileSync(
    join(outDir, 'ATTRIBUTION.txt'),
    'Map data (c) OpenStreetMap contributors, available under the Open Database Licence (ODbL): https://www.openstreetmap.org/copyright\n' +
      `Additional building footprints and heights: Overture Maps Foundation, release ${release}, ODbL: https://docs.overturemaps.org/attribution/\n`,
  )
  console.log(JSON.stringify(stats), `-> ${outDir} (${chunks.size} chunks, chunk size ${CHUNK_SIZE} m)`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main()
