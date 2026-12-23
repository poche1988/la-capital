/** The projection lives in the client (single source of truth); see client/src/world/geoProjection.ts. */
import { latLonToWorld, ORIGIN, worldToLatLon, type LatLon } from '../../../client/src/world/geoProjection.ts'

export { ORIGIN, type LatLon }

export function project(p: LatLon): [number, number] {
  const { x, z } = latLonToWorld(p.lat, p.lon)
  return [x, z]
}

export function unproject(x: number, z: number): LatLon {
  return worldToLatLon(x, z)
}
