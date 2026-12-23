import { Color, ShapeUtils, Vector2 } from 'three'
import type { AreaKind, ChunkArea } from './types'

export interface AreaMesh {
  readonly positions: Float32Array
  readonly colors: Float32Array
  readonly uvs: Float32Array
}

const COLORS: Record<AreaKind, readonly string[]> = {
  park: ['#7fa24f', '#88aa55', '#779a4a'],
  grass: ['#8a9f55', '#93a45c', '#82985a'],
  wood: ['#5f8a45', '#56803f', '#668f4b'],
  pitch: ['#5f9a3f', '#68a246'],
  water: ['#3f7f8c'],
}
const HEIGHT: Record<AreaKind, number> = { grass: 0.010, park: 0.012, wood: 0.014, pitch: 0.02, water: 0.025 }
/** Metres of ground covered by one repeat of the grass texture. */
export const GRASS_TILE = 5

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Triangulated flat polygons for land areas or water. Holes (multipolygons) are not supported yet. */
export function buildAreas(areas: readonly ChunkArea[], water: boolean): AreaMesh {
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const color = new Color()
  for (const a of areas) {
    if ((a.kind === 'water') !== water) continue
    const pts: Vector2[] = []
    for (let i = 0; i + 1 < a.ring.length; i += 2) pts.push(new Vector2(a.ring[i], a.ring[i + 1]))
    if (pts.length < 3) continue
    const palette = COLORS[a.kind]
    color.set(palette[hash(a.id) % palette.length] ?? '#888888')
    const y = HEIGHT[a.kind]
    for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) {
      for (const idx of [i, j, k]) {
        const p = pts[idx ?? 0]
        if (!p) continue
        positions.push(p.x, y, p.y)
        colors.push(color.r, color.g, color.b)
        uvs.push(p.x / GRASS_TILE, p.y / GRASS_TILE)
      }
    }
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), uvs: new Float32Array(uvs) }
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
