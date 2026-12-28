import data from './barrios.json'
import limits from './limits.json'
import { urbanFalloff } from '../../world/urbanZone'
import { pointInRing } from './areas'
import type { Club } from '../player/clubKit'

/** Neighbourhoods, written by tools/worldgen/barrios.mjs. Metres; x east, z south of the Monumento. */
export interface Villa {
  readonly name: string
  /** Homes counted by the national register (RENABAP). */
  readonly homes: number
  readonly ring: readonly number[]
}
export const VILLAS: readonly Villa[] = data.villas
export const FONAVIS: readonly { readonly name: string; readonly box: readonly number[] }[] = data.fonavis
const NAMES = data.names as unknown as readonly (readonly [string, number, number])[]

const CELL = 250
const cells = new Map<string, Villa[]>()
export const ringBox = (r: readonly number[]): [number, number, number, number] => {
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i + 1 < r.length; i += 2) [x0, z0, x1, z1] = [Math.min(x0, r[i]!), Math.min(z0, r[i + 1]!), Math.max(x1, r[i]!), Math.max(z1, r[i + 1]!)]
  return [x0, z0, x1, z1]
}
for (const v of VILLAS) {
  const [x0, z0, x1, z1] = ringBox(v.ring)
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) cells.set(`${i}_${j}`, [...(cells.get(`${i}_${j}`) ?? []), v])
}
const NONE: readonly Villa[] = []
export const villasIn = (cx: number, cz: number): readonly Villa[] => cells.get(`${cx}_${cz}`) ?? NONE
export const villaAt = (x: number, z: number): Villa | undefined => villasIn(Math.floor(x / CELL), Math.floor(z / CELL)).find((v) => pointInRing(v.ring, x, z))
export const fonaviAt = (x: number, z: number): (typeof FONAVIS)[number] | undefined => FONAVIS.find(({ box: b }) => x > b[0]! && z > b[1]! && x < b[2]! && z < b[3]!)

/** How rough a place is, 0…1: settlements and estates most, the centre and Bv. Oroño least. */
export function dangerAt(x: number, z: number): number {
  if (villaAt(x, z)) return 1
  if (fonaviAt(x, z)) return 0.85
  return 0.08 + 0.32 * urbanFalloff(x, z)
}

/** Seconds between two attempts of the motochorros, and how many bikes come at once. */
export const gangEvery = (danger: number): number => 420 - 375 * Math.pow(danger, 0.6)
export const gangSize = (danger: number): number => (danger > 0.8 ? 2 : 1)
/** Share of the people on the street who are after your phone. */
export const thugShare = (danger: number): number => 0.004 + 0.13 * danger

/** The limits the city itself draws for its neighbourhoods (tools/worldgen/limits.mjs). */
const LIMITS = (limits as unknown as readonly (readonly [string, readonly number[]])[]).map(([name, ring]) => ({ name, ring, box: ringBox(ring) }))
export const barrioAt = (x: number, z: number): string | undefined => LIMITS.find(({ ring, box: b }) => x > b[0] && z > b[1] && x < b[2] && z < b[3] && pointInRing(ring, x, z))?.name

/** The settlement, neighbourhood or estate a point is in, as it is called in the city. */
export function nameAt(x: number, z: number): string {
  const v = villaAt(x, z)
  if (v) return /^villa|^la |^los |^el |^las /i.test(v.name) ? v.name : `Barrio ${v.name}`
  const b = barrioAt(x, z)
  if (b) return b
  const f = fonaviAt(x, z)
  if (f) return f.name
  let [best, least] = ['Rosario', 1500 * 1500]
  for (const [name, nx, nz] of NAMES) {
    const d = (nx - x) ** 2 + (nz - z) ** 2
    if (d < least) [best, least] = [name, d]
  }
  return best
}

export type { Club }
export interface Turf {
  readonly club: Club
  /** 0 nobody's … 1 its own streets. */
  readonly strength: number
}
const ramp = (v: number, from: number, to: number): number => {
  const k = Math.max(0, Math.min(1, (v - from) / (to - from)))
  return k * k * (3 - 2 * k)
}
/**
 * Whose streets these are. Red and black around the Parque de la Independencia and from there to the south and the west;
 * blue and yellow around the ground in Arroyito and the whole north. The centre belongs to nobody, and along the border
 * the blocks are mixed.
 */
export function clubZone(x: number, z: number): Turf {
  const park = 1 - ramp(Math.hypot(x - GROUNDS.fiebre[0], z - GROUNDS.fiebre[1]), 700, 1700)
  const south = ramp(z, 700, 1700)
  const west = (1 - ramp(x, -3300, -2700)) * ramp(z, -900, 100)
  const ground = 1 - ramp(Math.hypot(x - GROUNDS.guerreros[0], z - GROUNDS.guerreros[1]), 1100, 2100)
  const north = 1 - ramp(z, -2500, -1500)
  const [red, blue] = [Math.max(park, south, west), Math.max(ground, north)]
  const [i, j] = [Math.floor(x / 420), Math.floor(z / 420)]
  const roll = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1
  const club = roll < 0.5 + (red - blue) * 0.5 ? 'fiebre' : 'guerreros'
  return { club, strength: Math.max(0, club === 'fiebre' ? red - blue : blue - red) }
}
/** Centre of the ground of each club. */
export const GROUNDS: Readonly<Record<Club, readonly [x: number, z: number]>> = { fiebre: [-2750, 900], guerreros: [-4000, -3700] }
/** How jealously a club guards a place: 1 at its ground and the streets around it, 0 from 950 m on. */
export const guardOf = (club: Club, x: number, z: number): number => 1 - ramp(Math.hypot(x - GROUNDS[club][0], z - GROUNDS[club][1]), 450, 950)
/** Whose colours the walls and the lamp posts wear. */
export const clubAt = (x: number, z: number): Club => clubZone(x, z).club
