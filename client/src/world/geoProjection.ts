/**
 * Local game coordinates for Rosario. Pure functions with no imports, shared by the client and the offline world
 * generator (tools/worldgen imports this file directly).
 *
 * Origin (0, 0, 0) is the Monumento Nacional a la Bandera. Axes: +x east, +z south (north is -z), metres.
 * Local equirectangular projection with the WGS84 metres-per-degree at the origin latitude; error < 1 m within ~10 km.
 */

export const ORIGIN = { lat: -32.947713, lon: -60.630465 } as const
export const CHUNK_SIZE = 250

export interface LatLon {
  readonly lat: number
  readonly lon: number
}

const RAD = Math.PI / 180
const phi = ORIGIN.lat * RAD
/** WGS84 metres per degree of latitude / longitude at the origin latitude (-32.95°). */
export const METRES_PER_DEG_LAT = 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi) - 0.0023 * Math.cos(6 * phi)
export const METRES_PER_DEG_LON = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi) + 0.118 * Math.cos(5 * phi)

export function latLonToWorld(lat: number, lon: number): { x: number; z: number } {
  return { x: (lon - ORIGIN.lon) * METRES_PER_DEG_LON, z: (ORIGIN.lat - lat) * METRES_PER_DEG_LAT }
}

export function worldToLatLon(x: number, z: number): LatLon {
  return { lat: ORIGIN.lat - z / METRES_PER_DEG_LAT, lon: ORIGIN.lon + x / METRES_PER_DEG_LON }
}

/** Chunk grid cell containing a world point; the chunk covers [cx*250, cx*250+250) on x and likewise on z. */
export function worldToChunk(x: number, z: number): { cx: number; cz: number } {
  return { cx: Math.floor(x / CHUNK_SIZE), cz: Math.floor(z / CHUNK_SIZE) }
}

/** Name of the chunk containing a world point, e.g. "chunk_-3_12". */
export function worldToChunkCoords(x: number, z: number): string {
  const { cx, cz } = worldToChunk(x, z)
  return `chunk_${cx}_${cz}`
}

/** File id of a chunk (client/public/world/chunks/<id>.json). */
export function chunkFileId(cx: number, cz: number): string {
  return `${cx}_${cz}`
}
