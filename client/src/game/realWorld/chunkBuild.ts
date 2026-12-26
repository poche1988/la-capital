import { clearStreets } from './streetClearance'
import { parkChunk } from './parkRules'
import { BufferAttribute, BufferGeometry } from 'three'
import { buildFacades } from './facadeMesh'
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
  readonly bay?: Float32Array
}

export interface BuiltChunk {
  readonly balconies: Float32Array
  readonly details: Record<'Reveal' | 'Garage' | 'Condenser' | 'Tank', Float32Array>
  readonly shops: Float32Array
  readonly facades: GeometryArrays
  readonly roofs: GeometryArrays
  readonly roads: GeometryArrays
  readonly paint: GeometryArrays
  readonly sidewalk: GeometryArrays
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

function arrays(data: MeshData & { uvs?: Float32Array; bays?: Float32Array }, groundUp = false): GeometryArrays {
  let normal: Float32Array
  if (groundUp) {
    // Ground ribbons are wound either way depending on road direction, so their normals are forced up.
    normal = new Float32Array(data.positions.length)
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1
  } else {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(data.positions, 3))
    g.computeVertexNormals()
    normal = g.getAttribute('normal').array as Float32Array
  }
  return { position: data.positions, normal, color: data.colors, ...(data.uvs ? { uv: data.uvs } : {}), ...(data.bays ? { bay: data.bays } : {}) }
}

export function buildChunk(chunk: ChunkData, opts: BuildOptions): BuiltChunk {
  const mapped = chunk.buildings.filter((b) => !SKIPPED_BUILDINGS.has(b.kind) && !centroidExcluded(b.footprint, opts.exclusions))
  const infill = parkChunk(chunk) || chunk.overture ? [] : infillBuildings(chunk, opts.chunkSize, {
    ...(opts.boundary ? { boundary: opts.boundary } : {}),
    excluded: (x, z) => excludedAt(opts.exclusions, x, z),
  })
  const kept = clearStreets([...mapped, ...infill],opts.adjacentRoads ?? chunk.roads)
  const solid = buildBuildings(kept)
  const details = buildRoadDetails(chunk.roads)
  const indices = new Uint32Array(solid.positions.length / 3)
  for (let i = 0; i < indices.length; i++) indices[i] = i
  const kit = { Reveal: [] as number[], Garage: [] as number[], Condenser: [] as number[], Tank: [] as number[] }
  const modules = { ...(parkChunk(chunk) ? { details: kit } : {}), balconies: [] as number[], shops: [] as number[] }
  const facades = arrays(buildFacades(kept, modules))
  return {
    facades,
    details: { Reveal: new Float32Array(kit.Reveal), Garage: new Float32Array(kit.Garage), Condenser: new Float32Array(kit.Condenser), Tank: new Float32Array(kit.Tank) },
    balconies: new Float32Array(modules.balconies),
    shops: new Float32Array(modules.shops),
    roofs: arrays(buildBuildings(kept, 'roofs')),
    roads: arrays(buildRoads(chunk.roads), true),
    paint: arrays(details.paint, true),
    sidewalk: arrays(details.sidewalk, true),
    collider: { vertices: solid.positions, indices },
    buildingCount: kept.length,
  }
}

/** Every buffer of a built chunk, for zero-copy transfer out of the worker. */
export function transferables(b: BuiltChunk): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>()
  for (const g of [b.facades, b.roofs, b.roads, b.paint, b.sidewalk])
    for (const a of [g.position, g.normal, g.color, g.uv, g.bay]) if (a) out.add(a.buffer as ArrayBuffer)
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
  if (a.bay) g.setAttribute('aBay', new BufferAttribute(a.bay, 1))
  g.computeBoundingSphere()
  return g
}
