import { startPoint } from '../game/place'
import { CITIZENS } from '../game/people/looks'
import type { Place } from '../world/streets'
import type { HeroId } from '../game/player/cast'
import { dropWarmChunks, warmWorld } from '../game/realWorld/worldSource'
import type { WorldIndex } from '../game/realWorld/types'

const maps = (...names: string[]): string[] => names.flatMap((n) => ['diff', 'nor', 'rough'].map((m) => `textures/${n}_${m}.jpg`))

/** What every start needs, the slowest to arrive first. Files the game asks for but are missing here only load later. */
export const FIRST_FILES: readonly string[] = [
  'relief/relief.bin',
  'models/cars.glb', 'models/street.glb', 'models/motos.glb', 'models/offroad.glb', 'models/revolver.glb', 'models/pistol.glb',
  'park/walker.glb', 'park/fight.glb', ...CITIZENS.map((c) => `people/${c.id}.glb`),
  'park/foliage.png', 'park/impostors.png', 'park/forest.glb', 'park/park.glb', 'park/street_lamp_01.glb', 'park/shrub_01.glb', 'park/architecture.glb',
  'people/thug.glb', 'people/cop.glb', 'people/chorro.glb',
  'textures/bark_diff.jpg',
  ...maps('rough_concrete', 'asphalt_02', 'lawn', 'brick_wall_001', 'corrugated_iron_02', 'aerial_grass_rock', 'large_grey_tiles', 'travertine_blocks', 'beige_wall_001', 'park_gravel'),
]

/** The sectors that show around a place, the nearest first. */
export function sectorsAround(x: number, z: number, size: number, rings = 2): string[] {
  const [cx, cz] = [Math.floor(x / size), Math.floor(z / size)]
  const all: [number, string][] = []
  for (let dx = -rings; dx <= rings; dx++) for (let dz = -rings; dz <= rings; dz++) all.push([Math.hypot(dx, dz), `${cx + dx}_${cz + dz}`])
  return all.sort((a, b) => a[0] - b[0]).map(([, id]) => id)
}

const LANES = 4
const fetched = new Set<string>()

async function toCache(path: string): Promise<void> {
  if (fetched.has(path)) return
  fetched.add(path)
  const response = await fetch(import.meta.env.BASE_URL + path, { priority: 'low' })
  await response.arrayBuffer()
}

/**
 * Downloads, without building anything, what the game will ask for: files to the browser's cache and the map around the
 * chosen place to memory. Returns how to stop; the files under way still finish.
 */
export function warmUp(hero: HeroId, place: Place | null): () => void {
  let stopped = false
  const jobs: (() => Promise<unknown>)[] = [`people/${hero}.glb`, ...FIRST_FILES].map((path) => () => toCache(path))
  const lane = async (): Promise<void> => {
    while (!stopped) {
      const job = jobs.shift()
      if (!job) return
      // Offline or missing: the game asks again and says so.
      await job().catch(() => undefined)
    }
  }
  void warmWorld<WorldIndex>('index.json')
    .then((index) => {
      if (stopped) return
      const at = startPoint(index, place)
      const known = new Set(index.chunks.map((c) => c.id))
      const paths = sectorsAround(at.x, at.z, index.chunkSize).filter((id) => known.has(id)).map((id) => `chunks/${id}.json`)
      dropWarmChunks(paths)
      jobs.unshift(...paths.map((path) => () => warmWorld(path)))
    })
    .catch(() => undefined)
    .then(() => Promise.all(Array.from({ length: LANES }, lane)))
  return () => {
    stopped = true
  }
}
