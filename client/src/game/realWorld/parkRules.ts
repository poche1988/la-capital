import data from './parkData.json'
import type { ChunkData } from './types'

const hidden = new Set(data.hide)
/**
 * Footpaths mapped inside the gates of the club around El Coloso. The club floor is one sheet of concrete there, so the asphalt strips the street
 * pipeline would lay on it are left out.
 */
const PATHS = '1378184755 1378184761 1378184762 1378184763 1378206057 1378206062 1378206063 1378206064 1378206065 1378206066 1378206067 1378206068 1378206069 1378206070 1378206073 1378206075 1378206076 1378206077 1378206078 1378206079 1378206080 1378206081 1378206082 1378206085 1378206087 1378206088 1378206089 1378206090 1378206091 1378206092 1378761516 1378761517 1378761518 1415769621 1415769623 1415769626'
const CLUB_PATHS: ReadonlySet<string> = new Set(PATHS.split(' ').map((id) => 'w' + id))
const widths: Record<string, number> = data.widths
export const inPark = (x: number, z: number) => x >= -3505 && x <= -1995 && z >= 495 && z <= 2005
export const parkChunk = ({ cx, cz }: Pick<ChunkData, 'cx' | 'cz'>) => cx >= -15 && cx <= -8 && cz >= 1 && cz <= 8

export function applyPark(chunk: ChunkData): ChunkData {
  if (!parkChunk(chunk)) return chunk
  return {
    ...chunk,
    buildings: chunk.buildings.filter((b) => !hidden.has(b.id)),
    roads: chunk.roads.filter((r) => !CLUB_PATHS.has(r.id)).map((r) => (widths[r.id] ? { ...r, width: widths[r.id]! } : r)),
    areas: chunk.areas.filter((a) => !data.land.includes(a.id)),
  }
}
