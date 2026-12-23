import type { ChunkRoad } from './types'

/** Motorways and their ramps share the primary road style but have no pedestrian frontage. */
export function isPedestrianRoute(road: ChunkRoad): boolean {
  return !road.motorway && road.kind !== 'service' && road.points.length >= 4
}
