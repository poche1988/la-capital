import data from './parkData.json'
import type { ChunkData } from './types'

const hidden = new Set(data.hide)
const widths: Record<string, number> = data.widths
export const inPark = (x: number, z: number) => x >= -3505 && x <= -1995 && z >= 495 && z <= 2005
export const parkChunk = ({ cx, cz }: Pick<ChunkData, 'cx' | 'cz'>) => cx >= -15 && cx <= -8 && cz >= 1 && cz <= 8

export function applyPark(chunk: ChunkData): ChunkData {
  if (!parkChunk(chunk)) return chunk
  return {
    ...chunk,
    buildings: chunk.buildings.filter((b) => !hidden.has(b.id)),
    roads: chunk.roads.map((r) => (widths[r.id] ? { ...r, width: widths[r.id]! } : r)),
    areas: chunk.areas.filter((a) => !data.land.includes(a.id)),
  }
}
