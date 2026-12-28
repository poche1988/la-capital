import data from './landmarks.json'
import { applyPark } from './parkRules'
import { villaChunk } from './villaHouses'
import { houseOf } from './houses'
import { fonaviAt } from './barrios'
import { raise } from './bridgeData'
import { pointInRing } from './areas'
import { PETROL_STATIONS } from '../world/fuel'
import { SPECIES, type ForestTree } from './forestLod'
import type { ChunkBuilding, ChunkData, ChunkRoad } from './types'

/** A modelled landmark, written by tools/assets/landmarks/plan.mjs. Metres; x east, z south of the Monumento. */
export interface LandmarkInfo {
  readonly id: string
  readonly name: string
  readonly x: number
  readonly z: number
  /** Distance from the origin to its farthest point. */
  readonly radius: number
}

interface Entry extends LandmarkInfo {
  /** Generated buildings it takes the place of. */
  readonly hide: readonly string[]
  /** Grounds modelled with the landmark, as flat rings: generated trees, benches, paths and lawns are left out. */
  readonly clear: readonly (readonly number[])[]
  /** Paved squares and walks at street level: like `clear`, but people keep using their paths. */
  readonly floors?: readonly (readonly number[])[]
  /** Flat [x, z, species, height, ...]. */
  readonly trees: readonly number[]
}

const CHUNK = 250
export const LANDMARKS: readonly Entry[] = data.landmarks as unknown as readonly Entry[]
/** Carriageways of Bv. Oroño: 10 m each, which leaves the promenade its real width. */
const narrow = new Set(data.narrow)
const NARROW = 10
/** Streets of the old centre that are narrower than their map class, because a landmark's surveyed front says so. */
const widths = new Map(Object.entries(data.widths))
/** Peatonal Córdoba and Peatonal San Martín, whose buildings have shops all along. */
const MALLS = /^(cordoba|sanmartinpeatonal)\d/
const hidden = new Set([...LANDMARKS, ...PETROL_STATIONS].flatMap((l) => l.hide))

interface Ground { readonly ring: readonly number[]; readonly floor: boolean; readonly mall: boolean; readonly x0: number; readonly z0: number; readonly x1: number; readonly z1: number }
const grounds: readonly Ground[] = LANDMARKS.flatMap((l) => [...l.clear.map((ring) => ({ ring, floor: false, mall: false })), ...(l.floors ?? []).map((ring) => ({ ring, floor: true, mall: MALLS.test(l.id) }))]).map(({ ring, floor, mall }) => {
  const [xs, zs] = [ring.filter((_, i) => i % 2 === 0), ring.filter((_, i) => i % 2 === 1)]
  return { ring, floor, mall, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) }
})
/** Grounds by 250 m cell, so that each test only looks at its neighbours. */
const cells = new Map<string, Ground[]>()
for (const g of grounds)
  for (let i = Math.floor(g.x0 / CHUNK); i <= Math.floor(g.x1 / CHUNK); i++)
    for (let j = Math.floor(g.z0 / CHUNK); j <= Math.floor(g.z1 / CHUNK); j++) cells.set(`${i}_${j}`, [...(cells.get(`${i}_${j}`) ?? []), g])

const at = (x: number, z: number, floor: boolean): Ground | undefined =>
  cells.get(`${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`)?.find((g) => g.floor === floor && x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1 && pointInRing(g.ring, x, z))
const on = (x: number, z: number, floor: boolean): boolean => at(x, z, floor) !== undefined
/** Whether a point lies on the modelled grounds of a landmark. */
export const cleared = (x: number, z: number): boolean => on(x, z, false) || on(x, z, true)

/** Footpaths stop at the edge of a landmark's grounds; streets always go on. */
function cut(road: ChunkRoad): readonly ChunkRoad[] {
  if (road.kind !== 'footway' && road.kind !== 'service') return [road]
  const p = road.points
  // Paths over the paving of a square or a walk are still walked, just not drawn.
  const mid = Math.floor(p.length / 4) * 2
  const floor = at(p[mid]!, p[mid + 1]!, true) ?? at((p[0]! + p[2]!) / 2, (p[1]! + p[3]!) / 2, true)
  if (floor) return [{ ...road, hidden: true, ...(floor.mall ? { mall: true } : {}) }]
  // Points every 2 m at most, so that a long straight path is cut where the grounds begin.
  const dense: [number, number, boolean][] = []
  let touched = false
  for (let i = 0; i + 1 < p.length; i += 2) {
    const [x, z] = [p[i]!, p[i + 1]!]
    if (i > 0) {
      const [u, v] = [p[i - 2]!, p[i - 1]!]
      const n = Math.ceil(Math.hypot(x - u, z - v) / 2)
      for (let k = 1; k < n; k++) {
        const [a, b] = [u + ((x - u) * k) / n, v + ((z - v) * k) / n]
        dense.push([a, b, false])
        touched ||= on(a, b, false)
      }
    }
    dense.push([x, z, true])
    touched ||= on(x, z, false)
  }
  if (!touched) return [road]
  const runs: [number, number, boolean][][] = [[]]
  for (const q of dense) {
    if (on(q[0], q[1], false)) runs.push([])
    else runs[runs.length - 1]!.push(q)
  }
  return runs
    .filter((r) => r.length > 1)
    .map((r, k) => ({ ...road, id: `${road.id}~${k}`, points: r.filter((q, i) => q[2] || i === 0 || i === r.length - 1).flatMap(([x, z]) => [x, z]) }))
}

/** Whether an area lies on modelled grounds. Outlines run along the kerb, so each corner is tried 2 m further in. */
const mostly = (ring: readonly number[]): boolean => {
  const n = ring.length / 2
  let [cx, cz, inside] = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    cx += ring[2 * i]! / n
    cz += ring[2 * i + 1]! / n
  }
  for (let i = 0; i < n; i++) {
    const [dx, dz] = [cx - ring[2 * i]!, cz - ring[2 * i + 1]!]
    const t = Math.min(0.5, 2 / (Math.hypot(dx, dz) || 1))
    if (cleared(ring[2 * i]! + dx * t, ring[2 * i + 1]! + dz * t)) inside++
  }
  return inside > n * 0.6
}

/** Blocks of the housing estates: the map rarely has their height, which is three floors over a ground floor. */
function estate(b: ChunkBuilding): ChunkBuilding {
  if (b.kind === 'villa' || !fonaviAt(b.footprint[0]!, b.footprint[1]!)) return b
  const f = b.footprint
  let area = 0
  for (let i = 0; i + 1 < f.length; i += 2) area += f[i]! * f[(i + 3) % f.length]! - f[(i + 2) % f.length]! * f[i + 1]!
  return Math.abs(area) / 2 > 110 ? { ...b, kind: 'fonavi', height: b.est ? 12.4 : b.height } : b
}

const done = new WeakMap<ChunkData, ChunkData>()
/** The chunk as drawn: the park's corrections plus the landmarks' own grounds. */
export function applyRules(chunk: ChunkData): ChunkData {
  let out = done.get(chunk)
  if (!out) {
    const c = applyPark(villaChunk(chunk))
    out = {
      ...c,
      buildings: c.buildings.filter((b) => !hidden.has(b.id)).map(estate).map(houseOf),
      roads: c.roads.flatMap((r) => cut(narrow.has(r.id) ? { ...r, width: NARROW, oneWay: true } : widths.has(r.id) ? { ...r, width: widths.get(r.id)! } : r)).flatMap(raise),
      areas: c.areas.filter((a) => !mostly(a.ring)),
      trees: c.trees.filter((t) => !cleared(t.x, t.z)),
    }
    done.set(chunk, out)
  }
  return out
}

/** Landmarks standing in the loaded sectors. */
export function landmarksIn(chunks: readonly Pick<ChunkData, 'cx' | 'cz'>[]): readonly LandmarkInfo[] {
  return LANDMARKS.filter((l) => chunks.some((c) => c.cx === Math.floor(l.x / CHUNK) && c.cz === Math.floor(l.z / CHUNK)))
}

const kinds: readonly number[] = Object.values(SPECIES)
const planted: readonly ForestTree[] = LANDMARKS.flatMap((l) =>
  Array.from({ length: l.trees.length / 4 }, (_, i) => {
    const [x, z, species, height] = l.trees.slice(i * 4, i * 4 + 4) as [number, number, number, number]
    return { x, z, species: kinds.includes(species) ? species : SPECIES.platano, height, yaw: (Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) * Math.PI * 2 }
  }),
)
/** Trees and palms surveyed on the landmarks' grounds, for the loaded sectors. */
export function landmarkTrees(chunks: readonly Pick<ChunkData, 'cx' | 'cz'>[]): readonly ForestTree[] {
  const here = new Set(chunks.map((c) => `${c.cx}_${c.cz}`))
  return planted.filter((t) => here.has(`${Math.floor(t.x / CHUNK)}_${Math.floor(t.z / CHUNK)}`))
}
