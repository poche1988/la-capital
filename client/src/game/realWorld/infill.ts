import { STOREY, urbanFalloff, zoneLevels } from '../../world/urbanZone'
import { pointInRing } from './areas'
import type { ChunkBuilding, ChunkData, ChunkRoad } from './types'

/**
 * Procedural block infill. OpenStreetMap maps only a fraction of Rosario's buildings, so every street frontage that
 * is still empty gets a row of narrow lots (multiples of the classic 8.66 m "10 varas" lot), built up to the sidewalk.
 * Deterministic: the same chunk always produces the same buildings. Runs on the chunk's own data only.
 */

const LOT = 8.66
const SIDEWALK = 2.4
/** Gap between the sidewalk and the facade line. */
const SETBACK = 0.2
const FRONTAGE_KINDS = new Set(['primary', 'secondary', 'residential'])
const BLOCKING_AREAS = new Set(['water', 'park', 'pitch', 'wood'])
const CELL = 32

type Pt = readonly [number, number]

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function distToSegment(px: number, pz: number, x0: number, z0: number, x1: number, z1: number): number {
  const [dx, dz] = [x1 - x0, z1 - z0]
  const len2 = dx * dx + dz * dz
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / len2)) : 0
  return Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t))
}

/** Uniform grid of items by bounding box, for fast neighbourhood queries. */
class Grid<T> {
  private readonly cells = new Map<string, T[]>()
  add(item: T, x0: number, z0: number, x1: number, z1: number): void {
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const k = `${cx},${cz}`
        const list = this.cells.get(k)
        if (list) list.push(item)
        else this.cells.set(k, [item])
      }
  }
  near(x: number, z: number): readonly T[] {
    return this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []
  }
}

interface Segment {
  readonly x0: number
  readonly z0: number
  readonly x1: number
  readonly z1: number
  readonly clear: number
}

function bbox(ring: readonly number[]): [number, number, number, number] {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i + 1 < ring.length; i += 2) {
    const [x, z] = [ring[i] ?? 0, ring[i + 1] ?? 0]
    ;[x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)]
  }
  return [x0, z0, x1, z1]
}

export interface InfillOptions {
  /** City boundary (flat ring); lots outside it are dropped. */
  readonly boundary?: readonly number[]
  /** Extra keep-out test (e.g. stadium surroundings). */
  readonly excluded?: (x: number, z: number) => boolean
}

export function infillBuildings(chunk: ChunkData, chunkSize: number, opts: InfillOptions = {}): ChunkBuilding[] {
  const [minX, minZ] = [chunk.cx * chunkSize, chunk.cz * chunkSize]
  const [maxX, maxZ] = [minX + chunkSize, minZ + chunkSize]

  const segments = new Grid<Segment>()
  for (const r of chunk.roads) {
    // Footpaths only need their own width; streets keep the sidewalk clear as well.
    const clear = r.width / 2 + (FRONTAGE_KINDS.has(r.kind) ? SIDEWALK : 0.6)
    for (let i = 2; i + 1 < r.points.length; i += 2) {
      const s = { x0: r.points[i - 2] ?? 0, z0: r.points[i - 1] ?? 0, x1: r.points[i] ?? 0, z1: r.points[i + 1] ?? 0, clear }
      segments.add(s, Math.min(s.x0, s.x1) - clear, Math.min(s.z0, s.z1) - clear, Math.max(s.x0, s.x1) + clear, Math.max(s.z0, s.z1) + clear)
    }
  }
  const solids = new Grid<readonly number[]>()
  for (const b of chunk.buildings) solids.add(b.footprint, ...bbox(b.footprint))
  const blockers = new Grid<readonly number[]>()
  for (const a of chunk.areas) if (BLOCKING_AREAS.has(a.kind)) blockers.add(a.ring, ...bbox(a.ring))

  const onRoad = (x: number, z: number): boolean => segments.near(x, z).some((s) => distToSegment(x, z, s.x0, s.z0, s.x1, s.z1) < s.clear)
  const inSolid = (x: number, z: number): boolean => solids.near(x, z).some((f) => pointInRing(f, x, z))
  const inBlocker = (x: number, z: number): boolean => blockers.near(x, z).some((f) => pointInRing(f, x, z))

  const out: ChunkBuilding[] = []
  const roads: ChunkRoad[] = [...chunk.roads].filter((r) => FRONTAGE_KINDS.has(r.kind) && !r.motorway).sort((a, b) => (a.id < b.id ? -1 : 1))
  for (const road of roads) {
    const offset = road.width / 2 + SIDEWALK + SETBACK
    for (let i = 2; i + 1 < road.points.length; i += 2) {
      const [ax, az, bx, bz] = [road.points[i - 2] ?? 0, road.points[i - 1] ?? 0, road.points[i] ?? 0, road.points[i + 1] ?? 0]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < LOT) continue
      // Skip segments nowhere near this chunk.
      if (Math.max(ax, bx) < minX - 40 || Math.min(ax, bx) > maxX + 40 || Math.max(az, bz) < minZ - 40 || Math.min(az, bz) > maxZ + 40) continue
      const [dx, dz] = [(bx - ax) / len, (bz - az) / len]
      for (const side of [1, -1]) {
        const [nx, nz] = [-dz * side, dx * side]
        const r = rng(hash(`${road.id}:${i}:${side}`))
        let t = r() * 3
        while (t + LOT <= len) {
          const lots = 1 + Math.floor(r() * r() * 3)
          const width = Math.min(lots * LOT, len - t)
          const [fx, fz] = [ax + dx * t + nx * offset, az + dz * t + nz * offset]
          const f = urbanFalloff(fx, fz)
          const depth = 14 + r() * 8 + (1 - f) * 8
          const corners: Pt[] = [
            [fx, fz],
            [fx + dx * width, fz + dz * width],
            [fx + dx * width + nx * depth, fz + dz * width + nz * depth],
            [fx + nx * depth, fz + nz * depth],
          ]
          const id = `i${road.id}_${i}_${side}_${Math.round(t)}`
          t += width
          const [cx, cz] = [fx + dx * (width / 2) + nx * (depth / 2), fz + dz * (width / 2) + nz * (depth / 2)]
          if (cx < minX || cx >= maxX || cz < minZ || cz >= maxZ) continue // another chunk owns it
          // Samples: corners pulled 0.6 m inward, edge midpoints and the centre.
          const samples: Pt[] = [[cx, cz]]
          for (const [px, pz] of corners) samples.push([px + (cx - px) * (0.6 / (depth / 2)), pz + (cz - pz) * (0.6 / (depth / 2))])
          for (let k = 0; k < 4; k++) {
            const [p, q] = [corners[k] ?? [0, 0], corners[(k + 1) % 4] ?? [0, 0]]
            const [mx, mz] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
            samples.push([mx + (cx - mx) * 0.08, mz + (cz - mz) * 0.08])
          }
          if (samples.some(([x, z]) => onRoad(x, z) || inSolid(x, z))) continue
          if (inBlocker(cx, cz) || opts.excluded?.(cx, cz)) continue
          if (opts.boundary && !pointInRing(opts.boundary, cx, cz)) continue
          const footprint = corners.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10])
          // A mapped building's vertex inside the lot also blocks it.
          const [lx0, lz0, lx1, lz1] = bbox(footprint)
          if (solids.near(cx, cz).some((s) => pointInRing(footprint, ...centroid(s)))) continue
          const levels = zoneLevels(cx, cz, id)
          out.push({ id, footprint, height: levels * STOREY, kind: 'infill' })
          solids.add(footprint, lx0, lz0, lx1, lz1)
        }
      }
    }
  }
  return out
}

function centroid(ring: readonly number[]): [number, number] {
  let [x, z] = [0, 0]
  const n = ring.length / 2
  for (let i = 0; i + 1 < ring.length; i += 2) [x, z] = [x + (ring[i] ?? 0), z + (ring[i + 1] ?? 0)]
  return [x / n, z / n]
}
