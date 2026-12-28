import { gabled, isHouse } from './houses'
import { Color, ShapeUtils, Vector2 } from 'three'
import { fillLifts } from './buildingLevel'
import type { Crossing } from './footways'
import { ribbon, roadEnds, type Wedge } from './ribbon'
import type { ChunkBuilding, ChunkRoad, RoadKind } from './types'

/** Non-indexed triangle soup with per-vertex colours; flat normals come from computeVertexNormals. */
export interface MeshData {
  readonly positions: Float32Array
  readonly colors: Float32Array
  /** Buildings: height each vertex is drawn at. */
  readonly lifts?: Float32Array
}

/** Rosario paint: mostly off-whites, creams and greys, with a few faded colours. */
export const FACADES = ['#e9e4d8', '#d9d2c3', '#cfc9bd', '#e6d9bd', '#c9c7c2', '#d8b99a', '#b9b4aa', '#cdb9a6', '#dfe0dc', '#b4bdb0', '#c7a58c', '#e8dcc8', '#c9ab7c', '#aab3b8'] as const
/** Houses are painted more boldly than apartment blocks: ochre, brick pink, sage, sky blue among the creams. */
export const HOUSES = ['#e4dccb', '#d8b67e', '#cf9b7d', '#a9b89a', '#d9cdb4', '#a7b9c4', '#c98d74', '#e0cf9f', '#cdc7bb', '#b9a48c', '#d6b3a2', '#94a89c', '#dbd6cb', '#c2a06a'] as const
const TILE_ROOFS = ['#a3482b', '#8f4127', '#a95a35', '#7d3a24'] as const
const SHEET_ROOFS = ['#8f9391', '#7c4433', '#a0a3a1', '#6f7d78'] as const
const FLAT_ROOFS = ['#8d8a82', '#9a958a', '#7d7a73'] as const
const ROAD_COLORS: Record<RoadKind, string> = {
  primary: '#a4a4a8',
  secondary: '#acacb0',
  residential: '#b4b4b8',
  service: '#b8b2a6',
  footway: '#d2c6a8',
}
const SIDEWALK_WIDTH = 2.4
const ROAD_Y: Record<RoadKind, number> = { primary: 0.03, secondary: 0.04, residential: 0.05, service: 0.06, footway: 0.07 }

/** Fraction of wall colour kept at the ground; a cheap fake ambient occlusion. */
const WALL_BASE_SHADE = 0.72
export const RIDGE_HEIGHT = 1.9
const GABLE_MAX_HEIGHT = 9

export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Tile roofs are the exception in Rosario: most houses end in a flat terrace. */
export function pitchedRoof(b: ChunkBuilding): boolean {
  if (isHouse(b.kind)) return gabled(b.kind) && b.footprint.length === 8 && b.height <= GABLE_MAX_HEIGHT
  return b.kind !== 'villa' && b.kind !== 'fonavi' && b.footprint.length === 8 && b.height <= GABLE_MAX_HEIGHT && hashString(b.id) % 100 < 34
}

/** Whether the ridge joins the midpoints of the first and third sides (the shorter pair), whatever the winding. */
export function ridgeAcross(p: readonly (readonly [number, number])[]): boolean {
  const side = (i: number) => Math.hypot(p[(i + 1) % 4]![0] - p[i]![0], p[(i + 1) % 4]![1] - p[i]![1])
  return side(0) + side(2) <= side(1) + side(3)
}

class Soup {
  readonly positions: number[] = []
  readonly colors: number[] = []
  private readonly color = new Color()

  tri(a: readonly number[], b: readonly number[], c: readonly number[], hex: string, shade: readonly [number, number, number] = [1, 1, 1]): void {
    this.color.set(hex)
    const { r, g, b: blue } = this.color
    for (const [p, s] of [[a, shade[0]], [b, shade[1]], [c, shade[2]]] as const) {
      this.positions.push(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0)
      this.colors.push(r * s, g * s, blue * s)
    }
  }

  quad(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], hex: string, shade: readonly [number, number, number, number] = [1, 1, 1, 1]): void {
    this.tri(a, b, c, hex, [shade[0], shade[1], shade[2]])
    this.tri(a, c, d, hex, [shade[0], shade[2], shade[3]])
  }

  done(): MeshData {
    return { positions: new Float32Array(this.positions), colors: new Float32Array(this.colors) }
  }
}

function ringPoints(footprint: readonly number[]): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i + 1 < footprint.length; i += 2) pts.push([footprint[i] ?? 0, footprint[i + 1] ?? 0])
  return pts
}

function addBuilding(soup: Soup, b: ChunkBuilding, walls: boolean): void {
  const pts = ringPoints(b.footprint)
  if (pts.length < 3) return
  const h = b.height
  const seed = hashString(b.id)
  const facade = FACADES[seed % FACADES.length] ?? FACADES[0]
  for (let i = 0; walls && i < pts.length; i++) {
    const [x0, z0] = pts[i] ?? [0, 0]
    const [x1, z1] = pts[(i + 1) % pts.length] ?? [0, 0]
    soup.quad([x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, h, z0], facade, [WALL_BASE_SHADE, WALL_BASE_SHADE, 1, 1])
  }

  if (pitchedRoof(b)) {
    const [p0, p1, p2, p3] = pts as [[number, number], [number, number], [number, number], [number, number]]
    const shortFirst = ridgeAcross(pts)
    // Ridge joins the midpoints of the two short sides.
    const [a, b2, c, d] = shortFirst ? [p0, p1, p2, p3] : [p1, p2, p3, p0]
    const m01: [number, number] = [(a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2]
    const m23: [number, number] = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2]
    const r0 = [m01[0], h + RIDGE_HEIGHT, m01[1]]
    const r1 = [m23[0], h + RIDGE_HEIGHT, m23[1]]
    const roofs = b.kind === 'ingles' ? SHEET_ROOFS : TILE_ROOFS
    const tile = roofs[(seed >>> 8) % roofs.length] ?? TILE_ROOFS[0]
    const top = (p: readonly [number, number]) => [p[0], h, p[1]]
    soup.quad(top(b2), top(c), r1, r0, tile)
    soup.quad(top(d), top(a), r0, r1, tile)
    if (!walls) return // the facade mesh closes the gables
    soup.tri(top(a), top(b2), r0, facade)
    soup.tri(top(c), top(d), r1, facade)
    return
  }

  if (!walls) return // drawn as decks (facadeMesh.ts)
  const roof = FLAT_ROOFS[(seed >>> 8) % FLAT_ROOFS.length] ?? FLAT_ROOFS[0]
  const contour = pts.map(([x, z]) => new Vector2(x, z))
  for (const [i, j, k] of ShapeUtils.triangulateShape(contour, [])) {
    const [pa, pb, pc] = [pts[i ?? 0], pts[j ?? 0], pts[k ?? 0]]
    if (pa && pb && pc) soup.tri([pa[0], h, pa[1]], [pb[0], h, pb[1]], [pc[0], h, pc[1]], roof)
  }
}

/** Extrudes building footprints into walls plus a roof (gable for small rectangles, flat otherwise). */
export function buildBuildings(buildings: readonly ChunkBuilding[], parts: 'all' | 'roofs' = 'all'): MeshData {
  const soup = new Soup()
  const lifts: number[] = []
  for (const b of buildings) {
    addBuilding(soup, b, parts === 'all')
    if (parts === 'roofs') fillLifts(lifts, soup.positions.length / 3, b)
  }
  return { ...soup.done(), lifts: new Float32Array(lifts) }
}

/** Ring sector between two lateral offsets, closing the outside of a tight bend. */
function fillWedge(soup: Soup, w: Wedge, from: number, to: number, y: number, hex: string, shade: readonly [number, number] = [1, 1]): void {
  const steps = Math.max(1, Math.ceil(Math.abs(w.to - w.from) / 0.3))
  const at = (i: number, r: number) => {
    const a = w.from + ((w.to - w.from) * i) / steps
    return [w.at[0] + Math.cos(a) * r, y, w.at[1] + Math.sin(a) * r]
  }
  // The chords of the arc are pushed out so the edge is not cut short.
  const outer = to / Math.cos((w.to - w.from) / steps / 2)
  for (let i = 0; i < steps; i++) soup.quad(at(i, from), at(i + 1, from), at(i + 1, outer), at(i, outer), hex, [shade[0], shade[0], shade[1], shade[1]])
}

/**
 * Flat ribbons along road polylines, raised a few cm so wider roads do not z-fight with narrower ones. Bends and the
 * joints between OSM ways are closed: loose rectangles leave an open wedge there that shows the ground as a spike.
 */
export function buildRoads(roads: readonly ChunkRoad[], neighbours: readonly ChunkRoad[] = roads): MeshData {
  const soup = new Soup()
  const ends = roadEnds(neighbours)
  for (const road of roads) {
    const y = ROAD_Y[road.kind]
    const half = road.width / 2
    const color = ROAD_COLORS[road.kind]
    const { segments, wedges, caps } = ribbon(road, half + SIDEWALK_WIDTH, road.kind === 'footway' ? undefined : ends)
    for (const { a, b, na, nb } of segments)
      soup.quad(
        [a[0] - na[0] * half, y, a[1] - na[1] * half], [b[0] - nb[0] * half, y, b[1] - nb[1] * half],
        [b[0] + nb[0] * half, y, b[1] + nb[1] * half], [a[0] + na[0] * half, y, a[1] + na[1] * half], color)
    for (const w of wedges) fillWedge(soup, w, 0, half, y, color)
    for (const c of caps) fillWedge(soup, { at: c.at, side: 1, from: 0, to: Math.PI * 2 }, 0, c.r, y, color)
  }
  return soup.done()
}

const SIDEWALK_Y = 0.02
const PAINT_LIFT = 0.012
const SIDEWALK_KINDS: ReadonlySet<RoadKind> = new Set(['primary', 'secondary', 'residential'])

/** Road markings (centre line, dashes, edge lines) and sidewalk strips. Sidewalks sit just below every road so crossings stay clear. */
export function buildRoadDetails(roads: readonly ChunkRoad[], crossings: readonly Crossing[] = [], neighbours: readonly ChunkRoad[] = roads): { paint: MeshData; sidewalk: MeshData } {
  const paint = new Soup()
  const sidewalk = new Soup()
  const strip = (soup: Soup, x0: number, z0: number, x1: number, z1: number, nx: number, nz: number, from: number, to: number, y: number, hex: string, shade: readonly [number, number, number, number] = [1, 1, 1, 1]) =>
    soup.quad([x0 + nx * from, y, z0 + nz * from], [x1 + nx * from, y, z1 + nz * from], [x1 + nx * to, y, z1 + nz * to], [x0 + nx * to, y, z0 + nz * to], hex, shade)
  const ends = roadEnds(neighbours)
  for (const road of roads) {
    if (!SIDEWALK_KINDS.has(road.kind)) continue
    const { segments, wedges } = ribbon(road, road.width / 2 + SIDEWALK_WIDTH, ends)
    // A strip between two lateral offsets that meets the next segment along the mitre.
    const lane = (soup: Soup, { a, b, na, nb }: (typeof segments)[number], from: number, to: number, y: number, hex: string, shade: readonly [number, number, number, number] = [1, 1, 1, 1]) =>
      soup.quad([a[0] + na[0] * from, y, a[1] + na[1] * from], [b[0] + nb[0] * from, y, b[1] + nb[1] * from], [b[0] + nb[0] * to, y, b[1] + nb[1] * to], [a[0] + na[0] * to, y, a[1] + na[1] * to], hex, shade)
    const half = road.width / 2
    const y = ROAD_Y[road.kind] + PAINT_LIFT
    const twoWay = road.kind !== 'residential' || road.width >= 6
    let travelled = 0
    if (!road.motorway)
      for (const w of wedges) {
        fillWedge(sidewalk, w, half, half + 0.19, SIDEWALK_Y, '#aea79d', [0.55, 1])
        fillWedge(sidewalk, w, half + 0.19, half + 0.235, SIDEWALK_Y, '#635e58')
        fillWedge(sidewalk, w, half + 0.235, half + SIDEWALK_WIDTH, SIDEWALK_Y, '#c7bdaf', [0.86, 1])
      }
    for (const segment of segments) {
      const { a: [x0, z0], b: [x1, z1], len, n: [nx, nz] } = segment
      for (const side of [-1, 1] as const) {
        const a = side * half
        const b = side * (half + SIDEWALK_WIDTH)
        if (!road.motorway) {
          const seam = a + side * .19
          lane(sidewalk, segment, a, seam, SIDEWALK_Y, '#aea79d', [.55,.55,1,1])
          lane(sidewalk, segment, seam, seam + side*.045, SIDEWALK_Y, '#635e58')
          lane(sidewalk, segment, seam + side*.045, b, SIDEWALK_Y, '#c7bdaf', [.86,.86,1,1])
        }
        lane(paint, segment, side * (half - 0.45), side * (half - 0.3), y, '#e9e6dc')
      }
      if (twoWay) {
        if (road.motorway || road.oneWay || road.kind === 'residential') {
          // White lane dividers. One quad per dash, keeping phase across polyline vertices.
          const dash = road.motorway ? 5 : 3
          const period = road.motorway ? 12 : 7
          for (let d = -(travelled % period); d < len; d += period) {
            if (d + dash <= 0) continue
            const t0 = Math.max(0, d) / len
            const t1 = Math.min(len, d + dash) / len
            strip(paint, x0 + (x1 - x0) * t0, z0 + (z1 - z0) * t0, x0 + (x1 - x0) * t1, z0 + (z1 - z0) * t1, nx, nz, -0.08, 0.08, y, '#efece2')
          }
        } else {
          lane(paint, segment, -0.2, -0.08, y, '#e0b72a')
          lane(paint, segment, 0.08, 0.2, y, '#e0b72a')
        }
      }
      travelled += len
    }
  }
  for (const c of crossings) {
    if (!c.zebra) continue
    const len = Math.hypot(c.x1 - c.x0, c.z1 - c.z0)
    const [ux, uz] = [(c.x1 - c.x0) / len, (c.z1 - c.z0) / len]
    // Worn bars half a metre wide, clear of both kerbs.
    const bars = Math.floor((len - 0.8) / 1)
    const start = (len - bars + 0.5) / 2
    for (let i = 0; i < bars; i++) {
      const d = start + i
      const worn = 0.8 + 0.2 * Math.abs(Math.sin(c.x0 * 3.1 + i * 1.9))
      strip(paint, c.x0 + ux * d, c.z0 + uz * d, c.x0 + ux * (d + 0.5), c.z0 + uz * (d + 0.5), -uz, ux, -1.5, 1.5, 0.075, '#dedad0', [worn, worn, worn, worn])
    }
  }
  return { paint: paint.done(), sidewalk: sidewalk.done() }
}
