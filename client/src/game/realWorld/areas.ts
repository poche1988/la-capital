import { Color, ShapeUtils, Vector2 } from 'three'
import { relief, reliefAt } from '../../world/relief'
import type { AreaKind, ChunkArea } from './types'

export interface AreaMesh {
  readonly positions: Float32Array
  readonly colors: Float32Array
  readonly uvs: Float32Array
  /** Water: height each vertex is drawn at. */
  readonly lifts?: Float32Array
}

const COLORS: Record<AreaKind, readonly string[]> = {
  park: ['#c3cfae', '#ccd6b4', '#bac8a4'],
  grass: ['#d0d3ae', '#d8d8b2', '#c8cda8'],
  wood: ['#9fb586', '#94ab7c', '#a9bd90'],
  pitch: ['#a9d095', '#b4d89e'],
  water: ['#3f7f8c'],
  dirt: ['#c9ad8d', '#bfa386', '#cdb497'],
}
const HEIGHT: Record<AreaKind, number> = { dirt: 0.006, grass: 0.010, park: 0.012, wood: 0.014, pitch: 0.02, water: 0.025 }
/** Metres of ground covered by one repeat of the grass texture. */
export const GRASS_TILE = 5

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** The Paraná and the mouths of its creeks: 4 m above sea level, with y = 0 at 25 m (tools/worldgen/relief.py). */
export const RIVER = -21

/** Water is level: the river everywhere at its own height, a pond at the lowest point of its shore. */
export function waterLevel(ring: readonly number[]): number {
  let low = Infinity
  for (let i = 0; i + 1 < ring.length; i += 2) low = Math.min(low, reliefAt(ring[i]!, ring[i + 1]!))
  return relief() && low < -15.5 ? RIVER : Math.min(low, 1e3)
}

/** Triangulated flat polygons for land areas or water. Holes (multipolygons) are not supported yet. */
export function buildAreas(areas: readonly ChunkArea[], water: boolean, kind?: AreaKind): AreaMesh {
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const lifts: number[] = []
  const color = new Color()
  for (const a of areas) {
    if ((a.kind === 'water') !== water || (kind ? a.kind !== kind : a.kind === 'dirt')) continue
    const pts: Vector2[] = []
    for (let i = 0; i + 1 < a.ring.length; i += 2) pts.push(new Vector2(a.ring[i], a.ring[i + 1]))
    if (pts.length < 3) continue
    const palette = COLORS[a.kind]
    color.set(palette[hash(a.id) % palette.length] ?? '#888888')
    const y = HEIGHT[a.kind]
    const lift = water ? waterLevel(a.ring) : 0
    for (const face of ShapeUtils.triangulateShape(pts, [])) {
      const [a, b, c] = face.map((i) => pts[i]!) as [Vector2, Vector2, Vector2]
      // Rings arrive in either orientation. A face that points down is lit from below and renders almost black.
      const down = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 0
      for (const p of down ? [a, c, b] : [a, b, c]) {
        positions.push(p.x, y, p.y)
        if (water) lifts.push(lift)
        colors.push(color.r, color.g, color.b)
        uvs.push(p.x / GRASS_TILE, p.y / GRASS_TILE)
      }
    }
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), uvs: new Float32Array(uvs), ...(water ? { lifts: new Float32Array(lifts) } : {}) }
}

/** Even-odd point-in-polygon test on a flat ring. */
export function pointInRing(ring: readonly number[], x: number, z: number): boolean {
  let inside = false
  const n = ring.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi, xj, zj] = [ring[i * 2] ?? 0, ring[i * 2 + 1] ?? 0, ring[j * 2] ?? 0, ring[j * 2 + 1] ?? 0]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
