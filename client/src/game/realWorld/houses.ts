import { barrioAt } from './barrios'
import { hashString } from './mesh'
import type { ChunkBuilding } from './types'

/**
 * How the low houses of each neighbourhood are built (docs/ARQUITECTURA.md). The map gives where every house stands and
 * how much ground it covers, and hardly ever more: its kind follows from the neighbourhood. Deterministic per building.
 *
 * chorizo: Italian front on the pavement line, one tall storey, narrow openings, cornice and balusters, 1880–1930
 * petit:   town house of two or three floors in imitation stone, slate mansard
 * racional: plain render, long eaves over the windows, roller blinds, 1935–1960
 * chalet:  tiled gable, stone foot, 1940–1970
 * ingles:  railway brick with light lintels and a gable, 1885–1915
 * obra:    built by its owners a room at a time: bare brick or render upstairs, bars, irons waiting for the next floor
 */
export const HOUSE_KINDS = ['chorizo', 'racional', 'chalet', 'ingles', 'petit', 'obra'] as const
export type HouseKind = (typeof HOUSE_KINDS)[number]
export const isHouse = (kind: string): kind is HouseKind => (HOUSE_KINDS as readonly string[]).includes(kind)

/** Share of each kind, in the order above. */
type Mix = readonly [number, number, number, number, number, number]
const MIXES = {
  centre: [46, 24, 2, 2, 24, 2],
  old: [56, 28, 5, 3, 5, 3],
  pichincha: [74, 10, 0, 8, 6, 2],
  workshops: [44, 16, 3, 28, 1, 8],
  river: [24, 26, 34, 6, 6, 4],
  fisherton: [4, 18, 52, 22, 2, 2],
  park: [22, 34, 20, 4, 18, 2],
  chalets: [2, 14, 74, 2, 0, 8],
  saladillo: [34, 22, 14, 10, 6, 14],
  south: [28, 34, 14, 3, 0, 21],
  west: [10, 36, 18, 2, 0, 34],
  edge: [3, 20, 9, 1, 0, 67],
} as const satisfies Record<string, Mix>
type Style = keyof typeof MIXES
const BARRIOS: Readonly<Record<Style, readonly string[]>> = {
  centre: ['Centro', 'Martin', 'Nuestra Señora de Lourdes', 'España y Hospitales'],
  old: ['Abasto', 'República de la Sexta', 'Echesortu', 'Luis Agote', 'Cinco Esquinas', 'Arroyito', 'San Francisquito', 'Bella Vista'],
  pichincha: ['Pichincha'],
  workshops: ['Refinería', 'Puerto Norte', 'Barrio Industrial', 'Ludueña Sur'],
  river: ['Alberdi', 'La Florida', 'Florida Norte', 'Lomas de Alberdi', 'Sarmiento', 'La República'],
  fisherton: ['Fisherton', 'Fisherton Este', 'Aldea', 'Palos Verdes', 'Hostal del Sol Este', 'Hostal del Sol Oeste', 'Bosque de los Constituyentes', 'Antártida Argentina'],
  park: ['Barrio Parque'],
  chalets: ['Acindar', 'Barrio Plata', 'Parque Field', 'Barrio Jardín', 'Barrio Hipotecario', 'Las Delicias', 'Las Delicias Centro', 'Barrio Roca', 'Barrio Municipal'],
  saladillo: ['Saladillo', 'Saladillo Sur', 'Barrio de la Carne', 'Roque Sáenz Peña'],
  south: ['La Tablada', 'Tiro Suizo', 'Las Heras', 'Alvear', 'Domingo Matheu', 'La Guardia', 'Latinoamérica', 'Jorge Cura', 'Barrio Larrea', 'Arroyito Oeste', 'Parque Casado'],
  west: ['Belgrano', 'Belgrano Sur', 'Azcuénaga', 'Azcuénaga Sur', 'Ludueña', 'Empalme Graneros', 'Triángulo y Moderno', 'Godoy', 'San Eduardo', 'Carlos Casado', 'Parque Casas', 'Barrio Unión', 'La Cerámica', '7 de Septiembre', 'Cristalería', 'Rucci'],
  edge: [],
}
const styles = new Map(Object.entries(BARRIOS).flatMap(([s, names]) => names.map((n) => [n, s as Style] as const)))
export const styleAt = (x: number, z: number): Style => styles.get(barrioAt(x, z) ?? '') ?? 'edge'

/** Paint: what each kind is usually found in, and the bolder fronts of Pichincha. */
export const PAINTS: Readonly<Record<HouseKind, readonly string[]>> = {
  chorizo: ['#e3d6bb', '#d9c39a', '#cfc7b6', '#d8b98f', '#c9a183', '#dcd8cd', '#b7bfae', '#d9b7a0', '#e6dfcf', '#c4b391'],
  petit: ['#d2c9b6', '#c9c2b2', '#dbd3c2', '#bfb7a6'],
  racional: ['#dcd7ca', '#cfcabd', '#e4dfd2', '#c3c5bf', '#d6c7a8', '#b9c0be', '#e0cfb4'],
  chalet: ['#efeadd', '#f1e6cc', '#e6dcc8', '#ece9e2', '#e8d3b0'],
  ingles: ['#e8c9b4', '#f0cdb4', '#dcb8a2'],
  obra: ['#e2d8c4', '#a9c3c8', '#d8b47c', '#c5d0b0', '#d9a58c', '#bdb8ae', '#cfc9bc', '#d3c4d0'],
}
export const BOLD = ['#c8553d', '#d99a2b', '#3f7d86', '#7f9a5b', '#b5473c', '#e0b23f', '#5b7fa6', '#d9c7a0', '#9c4a5e', '#e3d6bb'] as const

const PLAIN = new Set(['yes', 'house', 'residential', 'infill', 'detached', 'semidetached_house', 'terrace'])
/** Smaller than this it is a shed at the back. */
const LEAST = 26
const areaOf = (f: readonly number[]): number => {
  let a = 0
  for (let i = 0; i + 1 < f.length; i += 2) a += f[i]! * f[(i + 3) % f.length]! - f[(i + 2) % f.length]! * f[i + 1]!
  return Math.abs(a) / 2
}

/** The same building as the kind of house it is; anything tall or with a use of its own stays as it was. */
export function houseOf(b: ChunkBuilding): ChunkBuilding {
  if (b.height > 10.2 || !PLAIN.has(b.kind)) return b
  const seed = hashString(b.id)
  const area = areaOf(b.footprint)
  const floors = Math.max(1, Math.round(b.height / 3.2))
  if (area < LEAST || area > 900) return { ...b, kind: 'obra' }
  const style = styleAt(b.footprint[0]!, b.footprint[1]!)
  const mix: Mix = MIXES[style]
  let roll = ((seed >>> 6) % 1000) / 10
  let kind: HouseKind = 'obra'
  for (const [i, share] of mix.entries()) {
    if (roll < share) {
      kind = HOUSE_KINDS[i]!
      break
    }
    roll -= share
  }
  if (kind === 'petit' && floors < 2) kind = 'chorizo'
  // A gable needs a plain plan.
  if ((kind === 'chalet' || kind === 'ingles') && b.footprint.length !== 8 && (seed >>> 3) % 2) kind = 'racional'
  // Rooms were four metres and a half high.
  const storey = !b.est ? b.height / floors : kind === 'chorizo' ? (floors > 1 ? 4.2 : 4.7) + (seed % 5) * 0.1 : kind === 'petit' ? 3.9 : kind === 'obra' ? 2.85 + (seed % 4) * 0.08 : 3.05 + (seed % 3) * 0.1
  return { ...b, kind, height: Math.min(10.2, Math.round(storey * floors * 100) / 100) }
}
/** Floors of a house, whose storeys are not all alike. */
export const floorsOf = (kind: HouseKind, height: number): number => Math.max(1, Math.round(height / (kind === 'chorizo' ? 4.4 : kind === 'petit' ? 3.8 : 3.1)))
/** Which of them carry a tiled or sheet gable. */
export const gabled = (kind: string): boolean => kind === 'chalet' || kind === 'ingles'
