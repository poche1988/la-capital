import { clearStreets } from './streetClearance'
import { splitFootways } from './footways'
import { relief, reliefStep } from '../../world/relief'
import { drape } from './drape'
import { parkChunk } from './parkRules'
import { BufferAttribute, BufferGeometry } from 'three'
import { buildDecks, buildFacades, type FacadeMesh } from './facadeMesh'
import { splitVillas } from './villaHouses'
import { muralMesh } from './murals'
import { infillBuildings } from './infill'
import { buildBuildings, buildRoadDetails, buildRoads, type MeshData } from './mesh'
import type { ChunkData } from './types'

/**
 * Everything heavy about a chunk, as plain typed arrays: runs inside the chunk Web Worker (see chunkWorker.ts), so the
 * main thread only wraps the arrays in BufferGeometries. Pure and deterministic.
 */

export type Exclusion = { readonly cx: number; readonly cz: number; readonly r: number }

export interface GeometryArrays {
  readonly position: Float32Array
  readonly normal: Float32Array
  readonly color: Float32Array
  readonly uv?: Float32Array
  /** Four values per vertex, see `FacadeMesh.bays`. */
  readonly bay?: Float32Array
  readonly index?: Uint32Array
  /** Buildings: the height each vertex is drawn at, in place of the ground under it. */
  readonly lift?: Float32Array
}

export interface BuiltChunk {
  readonly balconies: Float32Array
  readonly details: Record<'Condenser' | 'Tank', Float32Array>
  readonly shops: Float32Array
  readonly facades: GeometryArrays
  readonly roofs: GeometryArrays
  readonly decks: GeometryArrays
  /** Corrugated iron over the houses of the settlements. */
  readonly sheets: GeometryArrays
  readonly roads: GeometryArrays
  readonly paint: GeometryArrays
  readonly sidewalk: GeometryArrays
  readonly murals: GeometryArrays
  readonly collider: { readonly vertices: Float32Array; readonly indices: Uint32Array }
  readonly buildingCount: number
}

export interface BuildOptions {
  readonly adjacentRoads?: ChunkData['roads']
  readonly chunkSize: number
  readonly exclusions: readonly Exclusion[]
  readonly boundary?: readonly number[]
}

/** OSM stands/stadium shells are replaced by the stadium maquette. */
const SKIPPED_BUILDINGS = new Set(['grandstand', 'stadium'])

const excludedAt = (ex: readonly Exclusion[], x: number, z: number): boolean => ex.some((e) => Math.hypot(x - e.cx, z - e.cz) < e.r)

function centroidExcluded(fp: readonly number[], ex: readonly Exclusion[]): boolean {
  let [x, z, n] = [0, 0, 0]
  for (let i = 0; i + 1 < fp.length; i += 2) [x, z, n] = [x + (fp[i] ?? 0), z + (fp[i + 1] ?? 0), n + 1]
  return n > 0 && excludedAt(ex, x / n, z / n)
}

function faceUp({ positions: p, colors: c }: MeshData): void {
  const swap = (a: Float32Array, i: number) => {
    for (let k = 3; k < 6; k++) [a[i + k], a[i + k + 3]] = [a[i + k + 3]!, a[i + k]!]
  }
  for (let i = 0; i < p.length; i += 9) {
    const up = (p[i + 5]! - p[i + 2]!) * (p[i + 6]! - p[i]!) - (p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!)
    if (up >= 0) continue
    swap(p, i)
    swap(c, i)
  }
}

function facadeArrays(f: FacadeMesh): GeometryArrays {
  return { position: f.positions, normal: f.normals, color: f.colors, uv: f.uvs, bay: f.bays, index: f.index, lift: f.lifts }
}

function arrays(data: MeshData, groundUp = false): GeometryArrays {
  let normal: Float32Array
  if (groundUp) {
    // Ground ribbons are wound either way depending on road direction. Turn every face up as well as its normal:
    // double-sided materials flip the normal of a back face, which left some lane markings black.
    faceUp(data)
    normal = new Float32Array(data.positions.length)
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1
  } else {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(data.positions, 3))
    g.computeVertexNormals()
    normal = g.getAttribute('normal').array as Float32Array
  }
  return { position: data.positions, normal, color: data.colors, ...(data.lifts ? { lift: data.lifts } : {}) }
}

export function buildChunk(chunk: ChunkData, opts: BuildOptions): BuiltChunk {
  /** Streets follow the hill. */
  const onGround = (g: GeometryArrays): GeometryArrays => {
    if (!relief()) return g
    const [position, normal, color] = drape({ arrays: [g.position, g.normal, g.color], sizes: [3, 3, 3] }, reliefStep)
    return { position: position!, normal: normal!, color: color! }
  }
  const mapped = chunk.buildings.filter((b) => !SKIPPED_BUILDINGS.has(b.kind) && !centroidExcluded(b.footprint, opts.exclusions))
  const infill = parkChunk(chunk) || chunk.overture ? [] : infillBuildings(chunk, opts.chunkSize, {
    ...(opts.boundary ? { boundary: opts.boundary } : {}),
    excluded: (x, z) => excludedAt(opts.exclusions, x, z),
  })
  const kept = clearStreets(splitVillas([...mapped, ...infill]), opts.adjacentRoads ?? chunk.roads)
  const solid = buildBuildings(kept)
  // Bridges and their ramps are models of their own.
  const streets = chunk.roads.filter((r) => !r.heights)
  const { paths, crossings } = splitFootways(streets, opts.adjacentRoads ?? chunk.roads)
  const details = buildRoadDetails(streets, crossings, opts.adjacentRoads ?? chunk.roads)
  const indices = new Uint32Array(solid.positions.length / 3)
  for (let i = 0; i < indices.length; i++) indices[i] = i
  const modules = { balconies: [] as number[], shops: [] as number[], condensers: [] as number[], tanks: [] as number[], murals: [] as number[] }
  const facades = facadeArrays(buildFacades(kept, opts.adjacentRoads ?? chunk.roads, modules))
  return {
    facades,
    murals: muralMesh(modules.murals),
    details: { Condenser: new Float32Array(modules.condensers), Tank: new Float32Array(modules.tanks) },
    balconies: new Float32Array(modules.balconies),
    shops: new Float32Array(modules.shops),
    roofs: arrays(buildBuildings(kept, 'roofs')),
    decks: arrays(buildDecks(kept.filter((b) => b.kind !== 'villa')), true),
    sheets: arrays(buildDecks(kept.filter((b) => b.kind === 'villa')), true),
    roads: onGround(arrays(buildRoads([...streets.filter((r) => r.kind !== 'footway'), ...paths], opts.adjacentRoads ?? chunk.roads), true)),
    paint: onGround(arrays(details.paint, true)),
    sidewalk: onGround(arrays(details.sidewalk, true)),
    collider: { vertices: solid.positions, indices },
    buildingCount: kept.length,
  }
}

/** Every buffer of a built chunk, for zero-copy transfer out of the worker. */
export function transferables(b: BuiltChunk): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>()
  for (const g of [b.facades, b.roofs, b.decks, b.roads, b.paint, b.sidewalk, b.murals, b.sheets])
    for (const a of [g.position, g.normal, g.color, g.uv, g.bay, g.index, g.lift]) if (a) out.add(a.buffer as ArrayBuffer)
  out.add(b.balconies.buffer as ArrayBuffer)
  for (const rows of Object.values(b.details)) out.add(rows.buffer as ArrayBuffer)
  out.add(b.shops.buffer as ArrayBuffer)
  out.add(b.collider.vertices.buffer as ArrayBuffer)
  out.add(b.collider.indices.buffer as ArrayBuffer)
  return [...out]
}

export function toBufferGeometry(a: GeometryArrays): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(a.position, 3))
  g.setAttribute('normal', new BufferAttribute(a.normal, 3))
  g.setAttribute('color', new BufferAttribute(a.color, 3))
  if (a.uv) g.setAttribute('uv', new BufferAttribute(a.uv, 2))
  if (a.bay) g.setAttribute('aBay', new BufferAttribute(a.bay, 4))
  if (a.lift) g.setAttribute('aLift', new BufferAttribute(a.lift, 1))
  if (a.index) g.setIndex(new BufferAttribute(a.index, 1))
  g.computeBoundingSphere()
  return g
}
