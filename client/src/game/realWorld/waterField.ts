import { relief, reliefAt } from '../../world/relief'
import { RIVER, waterLevel } from './areas'
import { loadedChunks } from './chunkStore'
import { applyRules } from './landmarkRules'
import type { ChunkData } from './types'

/**
 * Where there is water, how high it stands and how deep it is: the river, creeks and lagoons of the loaded sectors and
 * the lake of the park (docs/GAMEPLAY.md). Heights are flat ones, measured from the ground of the place like everything
 * else in the physics. The bed of the river is part of the relief; that of a pond is not, so its floor is dug here,
 * sloping down from the shore. A `bed` can therefore be below 0, where the flat ground of the city does not count.
 */
export interface Water {
  readonly surface: number
  readonly bed: number
  readonly depth: number
}

/** One sheet of water: its edges (x1, z1, x2, z2 …), the ones that are a shore, and the box around it. */
interface Body {
  readonly edges: Float64Array
  readonly shore: Float64Array
  readonly box: readonly [number, number, number, number]
  /** Height of the surface over y = 0 of the world, or null for a sheet that lies on the ground. */
  readonly level: number | null
  readonly deepest: number
}

const CHUNK = 250
/** How fast the floor of a pond goes down, and how far. */
const SLOPE = 0.45
const POND = 2.4
/** Fountains and garden pools, by the area they cover (m²). */
const SMALL: readonly (readonly [number, number])[] = [[120, 0.35], [600, 0.8]]
/** Sheets are drawn a little over the ground. */
const FILM = 0.025
/** The lake of the park is laid on its ground (Park.tsx). */
const LAKE_FILM = 0.042

const onSeam = (v: number, w: number): boolean => Math.abs(v - w) < 0.02 && Math.abs(v / CHUNK - Math.round(v / CHUNK)) < 1e-4

function makeBody(edges: readonly number[], level: number | null, deepest: number): Body {
  const shore: number[] = []
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < edges.length; i += 4) {
    const [ax, az, bx, bz] = [edges[i]!, edges[i + 1]!, edges[i + 2]!, edges[i + 3]!]
    box[0] = Math.min(box[0], ax, bx)
    box[1] = Math.min(box[1], az, bz)
    box[2] = Math.max(box[2], ax, bx)
    box[3] = Math.max(box[3], az, bz)
    // Where a sector was cut there is more water on the other side, not a shore.
    if (!onSeam(ax, bx) && !onSeam(az, bz)) shore.push(ax, az, bx, bz)
  }
  return { edges: new Float64Array(edges), shore: new Float64Array(shore), box, level, deepest }
}

export function ringBody(ring: readonly number[]): Body {
  const edges: number[] = []
  let [area, cut] = [0, false]
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length
    const [ax, az, bx, bz] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!]
    edges.push(ax, az, bx, bz)
    area += ax * bz - bx * az
    cut ||= onSeam(ax, bx) || onSeam(az, bz)
  }
  const small = cut ? undefined : SMALL.find(([most]) => Math.abs(area / 2) < most)
  return makeBody(edges, waterLevel(ring), small?.[1] ?? POND)
}

const sheets = new WeakMap<ChunkData, readonly Body[]>()
const bodiesOf = (chunk: ChunkData): readonly Body[] => {
  let out = sheets.get(chunk)
  if (!out) {
    out = applyRules(chunk).areas.filter((a) => a.kind === 'water' && a.ring.length >= 6).map((a) => ringBody(a.ring))
    sheets.set(chunk, out)
  }
  return out
}

let lake: Body | null = null
/** The lake of the park, from the triangles it is drawn with (x, z of each corner). Edges two of them share cancel out. */
export function setLake(triangles: readonly number[] | null): void {
  if (!triangles?.length) {
    lake = null
    return
  }
  const open = new Map<string, readonly number[]>()
  for (let i = 0; i + 5 < triangles.length; i += 6)
    for (let k = 0; k < 6; k += 2) {
      const j = i + ((k + 2) % 6)
      const e = [triangles[i + k]!, triangles[i + k + 1]!, triangles[j]!, triangles[j + 1]!]
      const key = [`${e[0]},${e[1]}`, `${e[2]},${e[3]}`].sort().join('|')
      if (!open.delete(key)) open.set(key, e)
    }
  lake = makeBody([...open.values()].flat(), null, POND)
}

/** Even-odd test over loose edges, so a sheet may have islands. */
function inside(b: Body, x: number, z: number): boolean {
  if (x < b.box[0] || z < b.box[1] || x > b.box[2] || z > b.box[3]) return false
  const e = b.edges
  let odd = false
  for (let i = 0; i < e.length; i += 4) {
    const [ax, az, bx, bz] = [e[i]!, e[i + 1]!, e[i + 2]!, e[i + 3]!]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd
  }
  return odd
}

function toShore(b: Body, x: number, z: number): number {
  const e = b.shore
  let best = Infinity
  for (let i = 0; i < e.length; i += 4) {
    const [ax, az] = [e[i]!, e[i + 1]!]
    const [dx, dz] = [e[i + 2]! - ax, e[i + 3]! - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z))
  }
  return best
}

/** Closer than this over a sheet of water, the ground of the city is no longer there to stand on (m). */
export const HOLE = 0.4
/** Shallower than this is a puddle. */
const DAMP = 0.06

export function waterIn(b: Body, x: number, z: number): Water | null {
  if (!inside(b, x, z)) return null
  const surface = b.level === null ? LAKE_FILM : b.level - reliefAt(x, z) + FILM
  if (surface < -0.3) return null // the sheet passes under the ground here
  // The river has its own bed in the relief. Ponds and narrow creeks, level with their ground, get one dug.
  const depth = surface > b.deepest ? surface : Math.max(surface, Math.min(b.deepest, toShore(b, x, z) * SLOPE))
  return depth < DAMP ? null : { surface, bed: surface - depth, depth }
}

/** The water at a point, whether or not something stands above it (a bridge, a jetty); null on dry land. */
export function waterAt(x: number, z: number): Water | null {
  const own = lake && waterIn(lake, x, z)
  if (own) return own
  const chunk = loadedChunks.get(`${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`)
  if (!chunk) {
    // Out on the river, past the sectors at hand: its bed says enough.
    const surface = relief() ? RIVER - reliefAt(x, z) + FILM : 0
    return surface > 1 ? { surface, bed: 0, depth: surface } : null
  }
  for (const b of bodiesOf(chunk)) {
    const w = waterIn(b, x, z)
    if (w) return w
  }
  return null
}

/** Water somebody on foot, or a driver who minds the car, does not go into. */
export const tooDeep = (x: number, z: number, limit = 0.7): boolean => (waterAt(x, z)?.depth ?? 0) > limit
