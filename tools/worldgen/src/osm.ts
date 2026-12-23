import { STOREY, urbanFalloff, zoneLevels } from '../../../client/src/world/urbanZone.ts'
import { simplify } from './geom.ts'
import { project } from './project.ts'

export interface OsmNode {
  type: 'node'
  id: number
  lat: number
  lon: number
  tags?: Record<string, string>
}
export interface OsmWay {
  type: 'way'
  id: number
  nodes: number[]
  tags?: Record<string, string>
}
export interface OsmRelation {
  type: 'relation'
  id: number
  tags?: Record<string, string>
  /** Present when fetched with `out geom`. */
  members?: { type: string; ref: number; role: string; geometry?: { lat: number; lon: number }[] }[]
}
export type OsmElement = OsmNode | OsmWay | OsmRelation

export interface Building {
  readonly id: string
  /** Footprint as flat [x0, z0, x1, z1, ...] in local metres, open ring (last point not repeated). */
  readonly footprint: number[]
  readonly height: number
  readonly kind: string
}

export type RoadKind = 'primary' | 'secondary' | 'residential' | 'service' | 'footway'

export interface Road {
  readonly id: string
  readonly kind: RoadKind
  readonly width: number
  /** Polyline as flat [x0, z0, x1, z1, ...]. */
  readonly points: number[]
  /** Motorway/trunk (e.g. the Circunvalación): no sidewalks and no building frontage. */
  readonly motorway?: true
}

export interface Landmark {
  readonly id: string
  readonly kind: 'stadium'
  readonly name: string
  readonly footprint: number[]
}

export type AreaKind = 'park' | 'grass' | 'wood' | 'water' | 'pitch'

export interface Area {
  readonly id: string
  readonly kind: AreaKind
  /** Open ring, flat [x0, z0, ...]. */
  readonly ring: number[]
  readonly name?: string
}

/** A single mapped tree: [x, z]. */
export interface Tree {
  readonly id: string
  readonly x: number
  readonly z: number
}

export interface ParsedWorld {
  readonly areas: Area[]
  readonly trees: Tree[]
  readonly buildings: Building[]
  readonly roads: Road[]
  readonly landmarks: Landmark[]
}

const FLOOR_HEIGHT = STOREY
export { urbanFalloff, zoneLevels }
const ROAD_WIDTHS: Record<RoadKind, number> = { primary: 14, secondary: 11, residential: 8, service: 5, footway: 2 }

function roadKind(highway: string | undefined): RoadKind | undefined {
  switch (highway) {
    case 'motorway': case 'trunk': case 'primary': case 'motorway_link': case 'trunk_link': case 'primary_link': return 'primary'
    case 'secondary': case 'tertiary': case 'secondary_link': case 'tertiary_link': return 'secondary'
    case 'residential': case 'unclassified': case 'living_street': return 'residential'
    case 'service': return 'service'
    case 'footway': case 'pedestrian': case 'path': case 'steps': case 'cycleway': return 'footway'
    default: return undefined
  }
}

export function areaKind(tags: Record<string, string>): AreaKind | undefined {
  if (tags['natural'] === 'water' || tags['waterway'] === 'riverbank') return 'water'
  if (tags['natural'] === 'wood' || tags['landuse'] === 'forest') return 'wood'
  if (tags['leisure'] === 'park' || tags['leisure'] === 'garden' || tags['leisure'] === 'recreation_ground') return 'park'
  if (tags['leisure'] === 'pitch') return 'pitch'
  if (tags['landuse'] === 'grass' || tags['landuse'] === 'meadow') return 'grass'
  return undefined
}

function buildingHeight(tags: Record<string, string>, area: number, ring: readonly number[], id: string): number {
  const explicit = Number.parseFloat(tags['height'] ?? '')
  if (Number.isFinite(explicit) && explicit > 0) return explicit
  const levels = Number.parseFloat(tags['building:levels'] ?? '')
  if (Number.isFinite(levels) && levels > 0) return levels * FLOOR_HEIGHT
  if (area > 1500 && ['industrial', 'warehouse', 'retail', 'supermarket'].includes(tags['building'] ?? '')) return 8
  let [x, z] = [0, 0]
  for (let i = 0; i + 1 < ring.length; i += 2) [x, z] = [x + (ring[i] ?? 0), z + (ring[i + 1] ?? 0)]
  const n = ring.length / 2
  return zoneLevels(x / n, z / n, id) * FLOOR_HEIGHT
}

export function polygonArea(ring: readonly number[]): number {
  let sum = 0
  const n = ring.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    sum += (ring[i * 2] ?? 0) * (ring[j * 2 + 1] ?? 0) - (ring[j * 2] ?? 0) * (ring[i * 2 + 1] ?? 0)
  }
  return Math.abs(sum) / 2
}

/** Turns an Overpass `out body; >; out skel qt;` element list into game-space features. */
export function parseOsm(elements: readonly OsmElement[]): ParsedWorld {
  const nodes = new Map<number, [number, number]>()
  const trees: Tree[] = []
  for (const e of elements) {
    if (e.type !== 'node') continue
    const p = project(e)
    nodes.set(e.id, p)
    if (e.tags?.['natural'] === 'tree') trees.push({ id: `n${e.id}`, x: p[0], z: p[1] })
  }

  const ringOf = (way: OsmWay): number[] | undefined => {
    const pts: number[] = []
    for (const id of way.nodes) {
      const p = nodes.get(id)
      if (!p) return undefined
      pts.push(p[0], p[1])
    }
    return pts
  }

  const buildings: Building[] = []
  const roads: Road[] = []
  const landmarks: Landmark[] = []
  const areas: Area[] = []
  for (const e of elements) {
    if (e.type !== 'way') continue
    const tags = e.tags ?? {}
    const pts = ringOf(e)
    if (!pts) continue
    const isStadium = tags['leisure'] === 'stadium' || tags['building'] === 'stadium'
    if (isStadium && pts.length >= 8) {
      landmarks.push({ id: `w${e.id}`, kind: 'stadium', name: tags['name'] ?? 'stadium', footprint: pts.slice(0, -2) })
    }
    if (tags['building'] && pts.length >= 8) {
      const ring = pts.slice(0, -2) // OSM closes rings by repeating the first node
      const area = polygonArea(ring)
      if (area < 6) continue
      buildings.push({ id: `w${e.id}`, footprint: ring, height: Math.round(buildingHeight(tags, area, ring, `w${e.id}`) * 10) / 10, kind: tags['building'] })
      continue
    }
    const area = areaKind(tags)
    if (area && !tags['building'] && pts.length >= 8) {
      areas.push({ id: `w${e.id}`, kind: area, ring: pts.slice(0, -2), ...(tags['name'] ? { name: tags['name'] } : {}) })
      continue
    }
    const kind = roadKind(tags['highway'])
    if (kind && pts.length >= 4) {
      const motorway = /^(motorway|trunk)(_link)?$/.test(tags['highway'] ?? '')
      roads.push({ id: `w${e.id}`, kind, width: ROAD_WIDTHS[kind], points: pts, ...(motorway ? { motorway: true as const } : {}) })
    }
  }
  return { buildings, roads, landmarks, areas, trees }
}

const key = (p: { lat: number; lon: number }): string => `${p.lat},${p.lon}`

/** Joins open member ways into closed rings by matching endpoints (reversing as needed). Unclosable chains are dropped. */
export function stitchRings(lines: readonly { lat: number; lon: number }[][]): { lat: number; lon: number }[][] {
  const pool = lines.filter((l) => l.length >= 2).map((l) => [...l])
  const rings: { lat: number; lon: number }[][] = []
  while (pool.length > 0) {
    const ring = pool.pop() ?? []
    let grew = true
    while (key(ring[0]!) !== key(ring[ring.length - 1]!) && grew) {
      grew = false
      const end = key(ring[ring.length - 1]!)
      for (let i = 0; i < pool.length; i++) {
        const l = pool[i]!
        if (key(l[0]!) === end) ring.push(...l.slice(1))
        else if (key(l[l.length - 1]!) === end) ring.push(...l.reverse().slice(1))
        else continue
        pool.splice(i, 1)
        grew = true
        break
      }
    }
    if (ring.length >= 4 && key(ring[0]!) === key(ring[ring.length - 1]!)) rings.push(ring)
  }
  return rings
}

/** Multipolygon relations fetched with `out geom` (water, parks): outer rings only, simplified to 2 m. */
export function parseRelations(elements: readonly OsmElement[]): Area[] {
  const areas: Area[] = []
  for (const e of elements) {
    if (e.type !== 'relation' || !e.members) continue
    const kind = areaKind(e.tags ?? {})
    if (!kind) continue
    const outers = e.members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry).map((m) => m.geometry ?? [])
    stitchRings(outers).forEach((ring, i) => {
      const pts: number[] = []
      for (const p of ring.slice(0, -1)) pts.push(...project(p))
      const simple = simplify(pts, 2)
      if (simple.length >= 6) areas.push({ id: `r${e.id}_${i}`, kind, ring: simple, ...(e.tags?.['name'] ? { name: e.tags['name'] } : {}) })
    })
  }
  return areas
}
