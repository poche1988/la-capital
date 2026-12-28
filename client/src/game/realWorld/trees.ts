import { inPark } from './parkRules'
import { createRng, deriveSeed, range } from '../world/rng'
import type { Box } from '../world/types'
import { pointInRing } from './areas'
import { SPECIES, type ForestTree } from './forestLod'
import type { ChunkArea, ChunkData } from './types'

export interface TreeSet {
  readonly trunks: Box[]
  /** Round crowns (icosahedron, 1 m diameter). */
  readonly crowns: Box[]
  /** Conifer cones (unit cone). */
  readonly cones: Box[]
  /** The same trees as they are drawn: species, height and turn. */
  readonly forest: ForestTree[]
}

/** Average spacing between trees (m) per area kind; 0 = none. */
const SPACING: Record<string, number> = { park: 12, wood: 7, grass: 34 }

/**
 * The named parks and squares, whose old trees close over the walks: metres between trees in the groves, how much of the
 * ground stays open (0 none, 1 half), and heights. No survey of park trees is published (docs/RELIEF.md), so these are
 * estimates by the character of each park.
 */
interface Grove {
  readonly gap: number
  readonly open: number
  readonly low: number
  readonly tall: number
}
const GROVES: readonly (readonly [RegExp, Grove])[] = [
  [/^Parque Urquiza/, { gap: 6.2, open: 0.3, low: 9, tall: 19 }],
  [/^Parque (Hipólito Yrigoyen|Regional Sur|Alem|Leandro)/, { gap: 6.4, open: 0.35, low: 9, tall: 19 }],
  // Wide lawns towards the river, with trees in masses.
  [/^(Parque Nacional de la Bandera|Anexo Parque|Paseo 20 de Junio|Parque de España|Parque de las Colectividades|Parque Sunchales|Parque Scalabrini Ortiz|Parque de la Arenera)/, { gap: 7, open: 0.65, low: 7, tall: 16 }],
  [/^(Parque|Bosque)/, { gap: 7.5, open: 0.5, low: 7, tall: 17 }],
  [/^(Plaza|Plazoleta|Jardín|Paseo)/, { gap: 7.5, open: 0.25, low: 8, tall: 18 }],
]
export const groveOf = (a: Pick<ChunkArea, 'kind' | 'name'>): Grove | undefined => (a.kind === 'park' && a.name ? GROVES.find(([name]) => name.test(a.name!))?.[1] : undefined)
/** Slow undulation from about -1 to 1: trees gather where it is high, and clearings open where it is low. */
const mass = (x: number, z: number): number => 0.5 * Math.sin(x * 0.047 + 1.7 * Math.sin(z * 0.026)) + 0.5 * Math.sin(z * 0.055 + 1.3 * Math.sin(x * 0.031))

const LEAVES = ['#4f7f3a', '#5c8c40', '#6a9a48', '#46703a', '#7da24f', '#8a9a3c'] as const
const CONIFER = ['#2f5a3a', '#3a6a40', '#2b4f35'] as const
const BARK = '#5a4330'

function distToSegment(px: number, pz: number, x0: number, z0: number, x1: number, z1: number): number {
  const [dx, dz] = [x1 - x0, z1 - z0]
  const len2 = dx * dx + dz * dz
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / len2)) : 0
  return Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t))
}

export function nearRoad(chunk: ChunkData, x: number, z: number, margin = 1.5): boolean {
  for (const r of chunk.roads) {
    const clear = r.width / 2 + margin
    for (let i = 2; i + 1 < r.points.length; i += 2) {
      const [ax, az, bx, bz] = [r.points[i - 2] ?? 0, r.points[i - 1] ?? 0, r.points[i] ?? 0, r.points[i + 1] ?? 0]
      // Asked for thousands of points at start, nearly all far from any one stretch.
      if ((ax < bx ? ax : bx) - clear > x || (ax > bx ? ax : bx) + clear < x || (az < bz ? az : bz) - clear > z || (az > bz ? az : bz) + clear < z) continue
      if (distToSegment(x, z, ax, az, bx, bz) < clear) return true
    }
  }
  return false
}

export function addTree(set: TreeSet, x: number, z: number, rng: () => number, low = 6, tall = 13): void {
  if (inPark(x, z)) return
  const height = range(rng, low, tall)
  const conifer = rng() < (tall > 13 ? 0.09 : 0.2)
  const trunkH = height * (conifer ? 0.25 : 0.42)
  // Species and turn come from the position, so the random sequence of the layout stays unchanged.
  const hash = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1
  const species = conifer ? SPECIES.alamo : hash < 0.45 ? SPECIES.platano : hash < 0.82 ? SPECIES.tipa : SPECIES.jacaranda
  set.forest.push({ x, z, species, height: height * 0.95, yaw: hash * Math.PI * 14 })
  set.trunks.push({ position: [x, trunkH / 2, z], scale: [0.35 + height * 0.02, trunkH, 0.35 + height * 0.02], color: BARK })
  if (conifer) {
    const color = CONIFER[Math.floor(rng() * CONIFER.length)] ?? CONIFER[0]
    set.cones.push({ position: [x, trunkH + (height - trunkH) * 0.5, z], scale: [height * 0.34, height - trunkH, height * 0.34], color })
    return
  }
  const color = LEAVES[Math.floor(rng() * LEAVES.length)] ?? LEAVES[0]
  const crown = height * 0.62
  // A main blob and two offset blobs give a more irregular, less ball-like silhouette.
  set.crowns.push({ position: [x, trunkH + crown * 0.45, z], scale: [crown, crown * 0.85, crown], color })
  for (let k = 0; k < 2; k++) {
    const a = rng() * Math.PI * 2
    const d = crown * 0.28
    set.crowns.push({ position: [x + Math.cos(a) * d, trunkH + crown * range(rng, 0.3, 0.6), z + Math.sin(a) * d], scale: [crown * 0.65, crown * 0.6, crown * 0.65], color })
  }
}

/**
 * Trees for the loaded chunks: OSM-tagged trees plus a deterministic scatter inside parks, woods and grass areas.
 * A tree is only placed inside a loaded chunk (so roads can be checked) and never on a road.
 */
export function buildTrees(chunks: readonly ChunkData[], chunkSize: number): TreeSet {
  const set: TreeSet = { trunks: [], crowns: [], cones: [], forest: [] }
  const byId = new Map(chunks.map((c) => [`${c.cx}_${c.cz}`, c]))
  const areas = new Map<string, ChunkArea>()
  for (const c of chunks) {
    for (const t of c.trees) if (!nearRoad(c, t.x, t.z, 0.35)) addTree(set, t.x, t.z, createRng(deriveSeed(7, hashId(t.id))))
    for (const a of c.areas) areas.set(a.id, a)
  }
  for (const a of areas.values()) {
    const grove = groveOf(a)
    const spacing = grove?.gap ?? SPACING[a.kind] ?? 0
    if (spacing === 0) continue
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i + 1 < a.ring.length; i += 2) {
      const [x, z] = [a.ring[i] ?? 0, a.ring[i + 1] ?? 0]
      ;[x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)]
    }
    const seed = hashId(a.id)
    for (let gx = Math.floor(x0 / spacing); gx <= Math.ceil(x1 / spacing); gx++)
      for (let gz = Math.floor(z0 / spacing); gz <= Math.ceil(z1 / spacing); gz++) {
        const rng = createRng(deriveSeed(seed, gx * 73856093 + gz * 19349663))
        // In a grove the places are nearly regular: any closer and trunks would touch.
        const x = (gx + (grove ? 0.2 + 0.6 * rng() : rng())) * spacing
        const z = (gz + (grove ? 0.2 + 0.6 * rng() : rng())) * spacing
        if ((grove ? mass(x, z) < grove.open * 1.3 - 1 || rng() < 0.06 : rng() < 0.15) || !pointInRing(a.ring, x, z)) continue
        const chunk = byId.get(`${Math.floor(x / chunkSize)}_${Math.floor(z / chunkSize)}`)
        if (!chunk || nearRoad(chunk, x, z)) continue
        if (!grove) {
          addTree(set, x, z, rng)
          continue
        }
        if (chunk.buildings.some((b) => Math.abs(b.footprint[0]! - x) < 120 && Math.abs(b.footprint[1]! - z) < 120 && pointInRing(b.footprint, x, z))) continue
        const before = set.forest.length
        addTree(set, x, z, rng, grove.low, grove.tall)
        if (set.forest.length > before && rng() < 0.4) {
          const turn = rng() * Math.PI * 2
          const [bx, bz] = [x + Math.cos(turn) * 1.9, z + Math.sin(turn) * 1.9]
          if (!nearRoad(chunk, bx, bz, 0.6)) set.forest.push({ x: bx, z: bz, species: SPECIES.bush, height: 0.7 + rng() * 0.7, yaw: turn })
        }
      }
  }
  return set
}

function hashId(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
