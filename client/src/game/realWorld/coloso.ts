import { colosoClub } from './colosoClub'
import { colosoKit, DOWN, lift, minus, PAINT, UP, type ColosoKit } from './colosoKit'
import { stadiumFrame, type MeshBuffers, type P2, type P3, type Part, type SeatSpot } from './stadiumKit'
import type { StadiumInfo } from './types'

/**
 * El Coloso (Estadio Marcelo Bielsa) as it stands in December 2026: the Lionel Messi upper tier opened on 20 July 2025
 * and the pitch-side boxes of the same year included. The plan is the OpenStreetMap survey; heights and row counts are
 * measured from photographs (about ±10%). Sources, measurements and what is interpreted: docs/COLOSO.md.
 * Pure: no renderer, no DOM. The rest of the club grounds is in colosoClub.ts.
 *
 * Ground frame: e = metres east, n = metres north, y = up; origin at the centre of the pitch. Every stand runs from left
 * to right as seen from the pitch, so its lettering reads correctly.
 */
export const COLOSO_ID = 'w462624889'

/** A surveyed cross-section of a stand: a point of its front edge and the matching one of its outer edge. */
export type Station = readonly [e: number, n: number, outE: number, outN: number]

export interface Plan {
  readonly at: (u: number, d: number) => P2
  readonly length: number
  /** Where the outline turns, 0..1. */
  readonly bends: readonly number[]
}
export function planOf(stations: readonly Station[]): Plan {
  const along = [0]
  for (let i = 1; i < stations.length; i++) {
    const [a, b] = [stations[i - 1]!, stations[i]!]
    along.push(along[i - 1]! + Math.hypot((b[0] + b[2] - a[0] - a[2]) / 2, (b[1] + b[3] - a[1] - a[3]) / 2))
  }
  const length = along[along.length - 1]!
  return {
    length,
    bends: along.map((s) => s / length),
    at(u, d) {
      const s = Math.max(0, Math.min(1, u)) * length
      let i = 1
      while (i < along.length - 1 && along[i]! < s) i++
      const t = (s - along[i - 1]!) / (along[i]! - along[i - 1]! || 1)
      const [a, b] = [stations[i - 1]!, stations[i]!]
      const m = (k: 0 | 1 | 2 | 3): number => a[k] + (b[k] - a[k]) * t
      return [m(0) + (m(2) - m(0)) * d, m(1) + (m(3) - m(1)) * d]
    },
  }
}

export interface Ring {
  readonly key: string
  readonly name: string
  readonly stations: readonly Station[]
  /** First and one past the last row of the full terrace that this piece carries. */
  readonly rows: readonly [number, number]
  readonly y0: number
  readonly rise: number
  /** Share of the depth taken by the rows; the rest is the walkway behind them. */
  readonly depth: number
  /** Rows from here up are red, the ones in front black. */
  readonly redFrom: number
  readonly seats: boolean
  /** Doors walked through at pitch level, by a point near them. */
  readonly doors: readonly P2[]
  /** Which rows end in a wall at the left and right ends. */
  readonly ends: readonly [readonly [number, number], readonly [number, number]]
  /** Text along the boards on top of the back wall. */
  readonly boards: readonly string[]
  readonly back: 'gallery' | 'platea' | 'visera'
}

const TERRACE = { y0: 0.9, rise: 0.32, depth: 0.87, redFrom: 12, seats: false } as const
const FULL = 23
/** Row where the terrace narrows as it turns the two east corners, over the passages. */
const HIGH = 11
/** Rows opened by a corner door; behind them the passage runs under the terrace. */
export const DOOR_ROWS = 9
const DOOR_WIDTH = 3.2
const HEADROOM = 3

export const RINGS: readonly Ring[] = [
  {
    ...TERRACE, key: 'norte', name: 'Popular Norte (Palomar)', rows: [0, FULL], back: 'gallery',
    stations: [
      [-59.5, 55.8, -71.1, 60.8], [-57.5, 56.2, -66.9, 66.5], [-54, 56.8, -61, 70.7], [-50, 57.3, -54.8, 74.8], [-47, 57.8, -48.9, 76.9], [-42.6, 58.2, -42.6, 77.5],
      [34.5, 58.5, 34.5, 77.5], [39, 58.2, 41.3, 76.2], [42.2, 58, 46.8, 73.9], [45, 57.8, 51.6, 70.5],
    ],
    doors: [[-54, 60], [-6.6, 62]],
    ends: [[0, FULL], [0, HIGH]],
    boards: ['LA CAPITAL', 'ROSARIO', 'LA CAPITAL', 'PALOMAR'],
  },
  {
    ...TERRACE, key: 'noreste', name: 'Codo Noreste', rows: [HIGH, FULL], back: 'gallery',
    stations: [[47.75, 63.1, 51.6, 70.5], [50, 60.6, 56.8, 65.1], [51.8, 57, 60.6, 61], [53.3, 51.2, 63, 54.5], [53.6, 46.9, 63.9, 46.9]],
    doors: [[52, 63]],
    ends: [[0, 0], [HIGH, FULL]],
    boards: ['LA CAPITAL'],
  },
  {
    key: 'este', name: 'Platea Este', rows: [0, 19], y0: 1.6, rise: 0.36, depth: 0.96, redFrom: 9, seats: true, back: 'platea',
    stations: [[50.4, 46.3, 63.7, 46.3], [50.2, 0, 63.1, 0], [50, -46.6, 62.5, -46.6]],
    doors: [], ends: [[0, 19], [0, 19]], boards: [],
  },
  {
    ...TERRACE, key: 'sureste', name: 'Codo Sureste', rows: [HIGH, FULL], back: 'gallery',
    stations: [[53.8, -47.2, 62.5, -47.2], [53.5, -53, 62.5, -54.6], [52.2, -57.5, 60.4, -61.7], [50.4, -61.2, 56, -67.6], [47.7, -64.1, 49.8, -71.6]],
    doors: [[53, -61.5]],
    ends: [[HIGH, FULL], [0, 0]],
    boards: ['DE VISITANTE'],
  },
  {
    ...TERRACE, key: 'sur', name: 'Popular Sur', rows: [0, FULL], back: 'gallery',
    stations: [
      [46, -58.3, 49.8, -71.6], [42, -58.4, 42.9, -75.6], [-41, -58.3, -41.8, -75.6], [-46, -58.2, -51.8, -73.7], [-50.5, -58, -58.8, -70], [-54.5, -57.3, -65.5, -66.5], [-58.4, -56.5, -68.2, -61.4],
    ],
    doors: [[-51.5, -61]],
    ends: [[0, HIGH], [0, FULL]],
    boards: ['LA HINCHADA MÁS POPULAR', 'NACÍ EN EL PARQUE', 'Y TE VENGO A ALENTAR'],
  },
  {
    key: 'visera', name: 'Platea Gerardo "Tata" Martino', rows: [0, 19], y0: 1.5, rise: 0.3, depth: 0.74, redFrom: 11, seats: true, back: 'visera',
    stations: [[-58.4, -56.5, -68.2, -61.4], [-55.5, -50.6, -72.6, -55], [-55.9, -41.6, -74.3, -46.8], [-55.8, 0, -74.3, 0], [-55.7, 48.4, -74.2, 48.4], [-57, 52.5, -73.5, 54.4], [-59.5, 55.8, -71.1, 60.8]],
    doors: [], ends: [[0, 19], [0, 19]], boards: [],
  },
]

export interface Lettering {
  readonly text: string
  /** Extent along the stand (metres from its left end) and rows from the front. */
  readonly a: readonly [number, number]
  readonly rows: readonly [number, number]
}
export interface Upper {
  readonly key: string
  readonly name: string
  /** Left end of the front edge, seen from the pitch; the stand runs along `along` and climbs along `out`. */
  readonly origin: P2
  readonly along: P2
  readonly out: P2
  readonly row: number
  readonly y0: number
  readonly rise: number
  /** The stepped back: up to which distance along the stand, and how many rows there. */
  readonly spans: readonly (readonly [to: number, rows: number])[]
  readonly vomitories: readonly number[]
  readonly mouth: readonly [number, number]
  /** Red to the left of this distance, black to the right. */
  readonly split: number
  readonly letters: readonly Lettering[]
  readonly crown: string
  /** Shorter lettering on the parapets of both ends. */
  readonly shoulders?: true
  readonly frames: number
  /** Distance of both rows of columns behind the front edge. */
  readonly columns: readonly [number, number]
  /** Depth reached by the gallery behind the vomitories, and where stairs climb to it. */
  readonly gallery: number
  readonly stairs: readonly { readonly a: number; readonly flights: number }[]
}
export const UPPERS: readonly Upper[] = [
  {
    key: 'messi', name: 'Lionel Andrés Messi', origin: [-46.6, 69], along: [1, 0], out: [0, 1], row: 0.717, y0: 11, rise: 0.414,
    spans: [[9.1, 20], [16.3, 26], [22.6, 30], [62.6, 35], [68.5, 26], [74.2, 22], [82.8, 18]],
    vomitories: [23.6, 58.8], mouth: [5, 11], split: 43.1,
    letters: [{ text: '1', a: [32.6, 41.8], rows: [2, 31] }, { text: '0', a: [44.2, 55], rows: [2, 31] }],
    crown: 'LIONEL MESSI', frames: 13, columns: [8.9, 12.9], gallery: 12.9,
    stairs: [],
  },
  {
    key: 'maradona', name: 'Diego Armando Maradona', origin: [36.3, -68.8], along: [-1, 0], out: [0, -1], row: 0.69, y0: 8.9, rise: 0.405,
    spans: [[5.6, 19], [18.3, 23], [52, 28], [65.7, 23], [71.8, 19]],
    vomitories: [11, 23.6, 48.6, 61], mouth: [4, 10], split: 35.3,
    letters: [{ text: '1', a: [27.4, 34.2], rows: [2, 25] }, { text: '0', a: [36, 45.4], rows: [2, 25] }],
    crown: 'DIEGO A. MARADONA', frames: 12, columns: [7.3, 11.1], gallery: 11.5,
    stairs: [{ a: 26.8, flights: 6 }, { a: 43.6, flights: 6 }],
  },
  {
    key: 'maxi', name: 'Maximiliano Rodríguez', origin: [58, 46.1], along: [0, -1], out: [1, 0], row: 0.8, y0: 9.5, rise: 0.515,
    spans: [[10.1, 20], [18.1, 26], [25.1, 30], [69.8, 34], [76.1, 26], [82.5, 22], [92, 18]],
    vomitories: [18.2, 71.5], mouth: [11, 16], split: 47.9, letters: [],
    crown: 'MAXI RODRÍGUEZ', shoulders: true, frames: 13, columns: [6.2, 22.4], gallery: 16.6,
    stairs: [{ a: 5.2, flights: 8 }, { a: 62, flights: 8 }],
  },
]
export const spanAt = (t: Upper, a: number): number => (t.spans.find(([to]) => a < to - 1e-6) ?? t.spans[t.spans.length - 1]!)[1]
export const lengthOf = (t: Upper): number => t.spans[t.spans.length - 1]![0]
export const tallest = (t: Upper): number => Math.max(...t.spans.map(([, r]) => r))
/** Floor of the vomitories of an upper tier and of the gallery behind them. */
export const floorOf = (t: Upper): number => t.y0 + t.rise * (t.mouth[0] - 1)

/** Fictional: the real banner and boards carry the club's name (docs/GAME_DESIGN.md). */
export const BANNER = ['EL MÁS GRANDE', 'DEL INTERIOR'] as const
/**
 * The "1974" across the lower north stand was painted over when the new tier was finished: it is on photographs up to
 * mid 2025 and gone from the ones of 2026. Set to true to bring it back.
 */
export const PALOMAR_1974 = false

export const TOWERS: readonly P2[] = [[56.8, 69.8], [-62.9, 70.6], [-57.6, -73.2], [63.4, -65.6]]
export const TOWER_HEIGHT = 40
/** Boxes along the pitch, opened in 2025 where the old "Vieja Amelia" terrace stood. */
export const BOXES = { count: 22, e: [-52.6, -43.2], n: [-54.6, 52] } as const

// ---- Texture atlases --------------------------------------------------------------------------------------------------

export const ATLAS = { width: 2048, height: 2560, row: 10, line: 40 } as const
export interface Strip {
  readonly y: number
  readonly h: number
}
/** Where every terrace, crown and board lives in the seating atlas. */
export const STRIPS: ReadonlyMap<string, Strip> = (() => {
  const out = new Map<string, Strip>()
  let y = 4
  const put = (key: string, h: number): void => {
    out.set(key, { y, h })
    y += h + 6
  }
  for (const r of RINGS) {
    put(r.key, (r.rows[1] - r.rows[0]) * ATLAS.row)
    if (r.boards.length) put(r.key + '/boards', ATLAS.line)
  }
  for (const t of UPPERS) {
    put(t.key, tallest(t) * ATLAS.row)
    put(t.key + '/crown', ATLAS.line)
  }
  put('banner', ATLAS.line)
  put('front', ATLAS.line)
  return out
})()

// ----------------------------------------------------------------------------------------------------------------------

/**
 * The way up to the Messi tier. Measured on the 2026 aerial photograph (camera solved from the pitch and the stand) and
 * on photographs of the back of the building: from the yard, two wide steel stairs run straight at the building and end
 * on its second floor; from there a concrete flight inside climbs one bay towards the centre, up to the vomitories.
 */
export const MESSI_STAIRS = {
  /** Middle of both outer stairs along the stand, and half their width: two lanes of 3.3 m. */
  at: [9.6, 73.2], half: 3.3,
  /** Heights of the slabs, below the gallery. */
  floors: [4.1, 8.3],
  /** The outer stair behind the columns: landing, then flights and landings by turns. */
  top: 5.5, flights: 5, run: 2.6, rest: 2.5,
  /** Inner flights: from their foot to their head along the stand, and between which depths. */
  shafts: [[14.03, 20.88], [68.77, 61.92]], b: [9.8, 12.6],
} as const

export interface ColosoModel {
  readonly bowl: MeshBuffers
  readonly frame: MeshBuffers
  readonly signs: MeshBuffers
  readonly glass: MeshBuffers
  /** Chain link and vertical bars; texture coordinates in metres. */
  readonly chain: MeshBuffers
  readonly bars: MeshBuffers
  readonly collider: { readonly vertices: Float32Array; readonly indices: Uint32Array }
  readonly rails: readonly Part[]
  readonly lamps: readonly Part[]
  readonly toWorld: (e: number, y: number, n: number) => P3
  readonly heading: (e: number, n: number) => number
}

interface Column {
  readonly u0: number
  readonly u1: number
  readonly open: boolean
}
export const nearestU = (plan: Plan, p: P2): number => {
  let [best, far] = [0, Infinity]
  for (let i = 0; i <= 800; i++) for (const d of [0.1, 0.25, 0.4]) {
    const q = plan.at(i / 800, d)
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (l < far) [best, far] = [i / 800, l]
  }
  return best
}
/** Breaks along a ring: its bends, a regular grid and both edges of every door. */
export function columnsOf(ring: Ring, plan: Plan): Column[] {
  const half = DOOR_WIDTH / 2 / plan.length
  const doors = ring.doors.map((p) => nearestU(plan, p))
  const edges = doors.flatMap((u) => [u - half, u + half])
  const bends = plan.bends.filter((u) => !doors.some((d) => Math.abs(d - u) < half + 0.3 / plan.length))
  const count = Math.round(plan.length / 3.2)
  const grid = Array.from({ length: count + 1 }, (_, i) => i / count).filter((u) => ![...bends, ...edges].some((e) => Math.abs(e - u) < 0.9 / plan.length) && !doors.some((d) => Math.abs(d - u) < half))
  const us = [...bends, ...edges, ...grid].sort((a, b) => a - b)
  return us.slice(0, -1).map((u0, i) => {
    const u1 = us[i + 1]!
    return { u0, u1, open: doors.some((d) => Math.abs((u0 + u1) / 2 - d) < half) }
  })
}

const v = (y: number): number => 1 - y / ATLAS.height

export function buildColoso(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>): ColosoModel {
  const kit = colosoKit(info)
  const { bowl, frame, signs, chain, bars, quad, beam, box, wall, rail, railing, board, wire, slab, solid, toWorld, lamps, heading } = kit
  const soup = (...pts: P3[]): void => void solid.push(...pts.flatMap((p) => [...toWorld(...p)]))

  /** Riser and tread of a row; the texture runs from the front row (bottom) to the last (top). */
  const step = (key: string, r: number, u: P2, front: (d: 0 | 1, y: 0 | 1) => [P3, P3], face: P3): void => {
    const strip = STRIPS.get(key)!
    const top = strip.y + strip.h - (r + 1) * ATLAS.row
    const [low, mid, high] = [v(top + ATLAS.row - 0.6), v(top + ATLAS.row * 0.55), v(top + 0.6)]
    const [a0, b0] = front(0, 0)
    const [a1, b1] = front(0, 1)
    const [a2, b2] = front(1, 1)
    if (r > 0) quad(bowl, a0, b0, b1, a1, face, '#ffffff', [u[0], low, u[1], mid])
    quad(bowl, a1, b1, b2, a2, UP, '#ffffff', [u[0], mid, u[1], high])
  }
  const strips = (key: string): [number, number] => {
    const s = STRIPS.get(key)!
    return [v(s.y + s.h - 0.8), v(s.y + 0.8)]
  }

  // ---- The ring: terraces, corners and both side stands ----
  for (const ring of RINGS) {
    const plan = planOf(ring.stations)
    const at = (u: number, d: number, y: number): P3 => {
      const [e, n] = plan.at(u, d)
      return [e, y, n]
    }
    const [first, last] = ring.rows
    const dAt = (r: number): number => (ring.depth * (r - first)) / (last - first)
    const yAt = (r: number): number => ring.y0 + ring.rise * r
    const top = yAt(last - 1)
    const wallAt = ring.back === 'gallery' ? (first ? 0.72 : 0.84) : ring.back === 'visera' ? 0.92 : 1
    const covered = (p: P2): boolean => ring.key === 'sur' && p[0] > -37 && p[0] < 38

    columnsOf(ring, plan).forEach(({ u0, u1, open }, i) => {
      const [f, g] = [plan.at((u0 + u1) / 2, 0), plan.at((u0 + u1) / 2, 1)]
      const l = Math.hypot(g[0] - f[0], g[1] - f[1])
      const back: P2 = [(g[0] - f[0]) / l, (g[1] - f[1]) / l]
      const inward: P2 = [-back[0], -back[1]]
      const face: P3 = [inward[0], 0, inward[1]]
      const cut = first ? first : DOOR_ROWS
      const from = open && !first ? cut : first
      for (let r = from; r < last; r++)
        step(ring.key, r - first, [u0, u1], (d, y) => [at(u0, dAt(r + d), yAt(r - 1 + y)), at(u1, dAt(r + d), yAt(r - 1 + y))], face)
      const [a, b, c, d] = [at(u0, dAt(from), yAt(from)), at(u1, dAt(from), yAt(from)), at(u1, dAt(last), top), at(u0, dAt(last), top)]
      soup(a, b, c, a, c, d)

      // Front: a low red wall, or the parapet over a corner passage.
      const [p, q] = [plan.at(u0, 0), plan.at(u1, 0)]
      if (first) {
        const sill = open ? HEADROOM : 0
        wall(p, q, sill, yAt(first) + 0.9, inward, PAINT.red, true)
        wall(p, q, yAt(first), yAt(first) + 0.9, back, PAINT.red)
        rail([p[0], yAt(first) + 0.93, p[1]], [q[0], yAt(first) + 0.93, q[1]], 0.08, PAINT.black)
      } else if (!open) wall(p, q, 0, yAt(0), inward, ring.seats ? PAINT.black : PAINT.deep, true)

      // Doors: the rows in front give way and a passage runs under the rest, out to the street side.
      if (open) {
        const [s, t] = [dAt(cut), wallAt]
        for (const [u, side] of [[u0, 1], [u1, -1]] as const) {
          const w: P3 = [(q[0] - p[0]) * side, 0, (q[1] - p[1]) * side]
          for (const o of [w, minus(w)]) {
            if (!first) quad(frame, at(u, 0, 0), at(u, s, 0), at(u, s, yAt(cut) + 0.9), at(u, 0, yAt(0) + 0.9), o, PAINT.red, undefined, o === w)
            quad(frame, at(u, s, 0), at(u, t, 0), at(u, t, HEADROOM), at(u, s, HEADROOM), o, o === w ? PAINT.soot : PAINT.deep, undefined, o === w)
          }
        }
        quad(frame, at(u0, 0, 0.05), at(u1, 0, 0.05), at(u1, 1, 0.05), at(u0, 1, 0.05), UP, PAINT.precast)
        quad(frame, at(u0, s, HEADROOM), at(u1, s, HEADROOM), at(u1, t, HEADROOM), at(u0, t, HEADROOM), DOWN, PAINT.concrete)
        if (!first) {
          const [m, n] = [plan.at(u0, s), plan.at(u1, s)]
          wall(m, n, HEADROOM, yAt(cut) + 0.9, inward, PAINT.red, true)
          wall(m, n, yAt(cut) - 0.1, yAt(cut) + 0.9, back, PAINT.red)
          rail([m[0], yAt(cut) + 0.93, m[1]], [n[0], yAt(cut) + 0.93, n[1]], 0.08, PAINT.black)
        }
      }

      // Walkway behind the last row.
      quad(frame, at(u0, ring.depth, top), at(u1, ring.depth, top), at(u1, 1, top), at(u0, 1, top), UP, PAINT.concrete, undefined, true)
      const [m, n] = [plan.at(u0, 1), plan.at(u1, 1)]
      const [w0, w1] = [plan.at(u0, wallAt), plan.at(u1, wallAt)]
      if (ring.back === 'platea') {
        wall(m, n, 0, top + 1.1, back, PAINT.black, true)
        wall(m, n, top, top + 1.1, inward, PAINT.red)
        return
      }
      if (ring.back === 'visera') return
      // The red gallery that crowns the old ring: slab on brackets, slotted balustrade, wire and painted boards.
      const under = top - 1.25
      quad(frame, at(u0, wallAt, top - 0.35), at(u1, wallAt, top - 0.35), at(u1, 1, top - 0.35), at(u0, 1, top - 0.35), DOWN, PAINT.deep)
      wall(m, n, top - 0.6, top + 0.95, back, PAINT.red, true)
      wall([m[0] + inward[0] * 0.14, m[1] + inward[1] * 0.14], [n[0] + inward[0] * 0.14, n[1] + inward[1] * 0.14], top, top + 0.95, inward, PAINT.red)
      slab([m, n, [n[0] + inward[0] * 0.14, n[1] + inward[1] * 0.14], [m[0] + inward[0] * 0.14, m[1] + inward[1] * 0.14]], top + 0.95, true, PAINT.bright)
      const width = Math.hypot(n[0] - m[0], n[1] - m[1])
      const mix = (t: number, o = 0): P2 => [m[0] + (n[0] - m[0]) * t + back[0] * o, m[1] + (n[1] - m[1]) * t + back[1] * o]
      const slots = Math.max(1, Math.floor(width / 0.42))
      for (let k = 0; k < slots; k++) {
        const s = (k + 0.5) / slots
        const [x, y] = [mix(s - 0.06 / width, 0.012), mix(s + 0.06 / width, 0.012)]
        if (k % 7) quad(frame, [x[0], top + 0.2, x[1]], [y[0], top + 0.2, y[1]], [y[0], top + 0.72, y[1]], [x[0], top + 0.72, x[1]], [back[0], 0, back[1]], PAINT.black)
      }
      beam([w0[0], under, w0[1]], [mix(0, -0.1)[0], top - 0.5, mix(0, -0.1)[1]], 0.28, 0.4, PAINT.red)
      const fence = covered(m) ? 0.7 : 1.65
      wire(chain, [m[0], top + 0.95, m[1]], [n[0], top + 0.95, n[1]], fence)
      rail([m[0], top + 0.95, m[1]], [m[0], top + 0.95 + fence, m[1]], 0.07, PAINT.steel)
      rail([m[0], top + 0.95 + fence, m[1]], [n[0], top + 0.95 + fence, n[1]], 0.06, PAINT.steel)
      const [b0, b1] = strips(ring.key + '/boards')
      const [x, y] = [mix(0, -0.06), mix(1, -0.06)]
      const [lo, hi] = [top + 1.05, top + 0.85 + fence]
      quad(bowl, [x[0], lo, x[1]], [y[0], lo, y[1]], [y[0], hi, y[1]], [x[0], hi, x[1]], face, '#ffffff', [u0, b0, u1, b1])
      wall(mix(0, -0.04), mix(1, -0.04), lo, hi, back, PAINT.soot)

      // Outside: black wall, with open bays on red frames where the white underside of the terrace shows.
      const bay = Math.floor(i / 2)
      const see = !open && !first && ring.key === 'norte' && f[0] > 2 && bay % 4 !== 3
      if (open) wall(w0, w1, HEADROOM, top - 0.35, back, PAINT.black, true)
      else if (!see) {
        wall(w0, w1, 0, top - 0.35, back, PAINT.black, true)
        if (ring.key === 'sur' && i % 2 === 0) {
          // Sheet-metal gates between red frames.
          const [g0, g1] = [plan.at(u0 + (u1 - u0) * 0.1, wallAt + 0.006), plan.at(u0 + (u1 - u0) * 0.9, wallAt + 0.006)]
          wall(g0, g1, 0.1, 3.4, back, PAINT.soot)
        }
      } else {
        quad(frame, at(u0, wallAt, top - 0.6), at(u1, wallAt, top - 0.6), at(u1, 0.06, yAt(0) - 0.1), at(u0, 0.06, yAt(0) - 0.1), DOWN, PAINT.white)
        wall(w0, w1, top - 1.7, top - 0.35, back, PAINT.red, true)
        wall(plan.at(u0, 0.35), plan.at(u1, 0.35), 0, yAt(8), back, PAINT.black, true)
        for (const [u, s] of [[u0, 1], [u1, -1]] as const) quad(frame, at(u, 0.35, 0), at(u, wallAt, 0), at(u, wallAt, top), at(u, 0.35, yAt(8)), [(n[0] - m[0]) * s, 0, (n[1] - m[1]) * s], PAINT.black)
      }
      if (i % 2 === 0 || see) beam([w0[0] + back[0] * 0.1, 0, w0[1] + back[1] * 0.1], [w0[0] + back[0] * 0.1, top - 0.6, w0[1] + back[1] * 0.1], 0.45, 0.45, PAINT.red, !open)
      beam([w0[0] + back[0] * 0.05, 3.7, w0[1] + back[1] * 0.05], [w1[0] + back[0] * 0.05, 3.7, w1[1] + back[1] * 0.05], 0.3, 0.32, PAINT.red)
    })

    // End walls, following the rows.
    for (const u of [0, 1] as const) {
      const [r0, r1] = ring.ends[u]
      const [a, b] = [plan.at(0, 0.5), plan.at(1, 0.5)]
      const s = u ? 1 : -1
      const out: P3 = [(b[0] - a[0]) * s, 0, (b[1] - a[1]) * s]
      for (let r = Math.max(r0, first); r < r1; r++)
        for (const o of [out, minus(out)])
          quad(frame, at(u, dAt(r), 0), at(u, dAt(r + 1), 0), at(u, dAt(r + 1), yAt(r) + 1.15), at(u, dAt(r), yAt(r) + 0.95), o, PAINT.red, undefined, o === out)
      if (r1 === last) for (const o of [out, minus(out)]) quad(frame, at(u, ring.depth, 0), at(u, 1, 0), at(u, 1, top + 1), at(u, ring.depth, top + 1), o, PAINT.red, undefined, o === out)
    }
    // Crush barriers on the terraces, in the short staggered runs of the photographs.
    if (!ring.seats)
      for (let r = first + 2; r < last - 1; r += 3) {
        const count = Math.floor(plan.length / 7.5)
        for (let k = 0; k < count; k++) {
          const u = (k + 0.25 + 0.5 * (((r - first - 2) / 3) % 2)) / count
          const half = 1.1 / plan.length
          const near = ring.doors.some((p) => Math.abs(nearestU(plan, p) - u) * plan.length < 3.4)
          if (near && r < DOOR_ROWS + 2) continue
          const [a, b] = [at(u - half, dAt(r + 0.2), yAt(r)), at(u + half, dAt(r + 0.2), yAt(r))]
          rail([a[0], a[1] + 1, a[2]], [b[0], b[1] + 1, b[2]], 0.07, PAINT.black)
          for (const p of [a, b]) rail(p, [p[0], p[1] + 1, p[2]], 0.06, PAINT.black)
        }
      }
  }

  // ---- Upper tiers: straight stands with a stepped back, on concrete frames ----
  for (const tier of UPPERS) {
    const length = lengthOf(tier)
    const messi = tier.key === 'messi'
    const maxi = tier.key === 'maxi'
    const raw = messi ? PAINT.precast : PAINT.concrete
    const p = (a: number, b: number, y: number): P3 => [tier.origin[0] + tier.along[0] * a + tier.out[0] * b, y, tier.origin[1] + tier.along[1] * a + tier.out[1] * b]
    const g = (a: number, b: number): P2 => [p(a, b, 0)[0], p(a, b, 0)[2]]
    const back: P3 = [tier.out[0], 0, tier.out[1]]
    const face = minus(back)
    const right: P3 = [tier.along[0], 0, tier.along[1]]
    const yAt = (r: number): number => tier.y0 + tier.rise * r
    const [m0, m1] = tier.mouth
    const floor = floorOf(tier)
    const half = 1.6
    const under = 0.55
    const isMouth = (a: number): boolean => tier.vomitories.some((x) => Math.abs(x - a) < half)
    const breaks = [0, ...tier.spans.map(([to]) => to), ...tier.vomitories.flatMap((x) => [x - half, x + half]), ...(messi ? MESSI_STAIRS.shafts.flat() : [])]
    const grid = Array.from({ length: Math.floor(length / 4) }, (_, i) => (i + 0.5) * 4).filter((a) => !breaks.some((b) => Math.abs(a - b) < 1.2) && !isMouth(a))
    const as = [...new Set([...breaks, ...grid])].sort((a, b) => a - b)
    const crown = strips(tier.key + '/crown')
    const widest = Math.max(...tier.spans.map(([to], i) => to - (tier.spans[i - 1]?.[0] ?? 0)))
    /** The two flights inside the Messi building leave holes in the floor of the gallery. */
    const shaft = (a: number): boolean => messi && MESSI_STAIRS.shafts.some(([x, y]) => a > Math.min(x, y) && a < Math.max(x, y))
    const depthAt = (a: number): number => Math.min(tier.gallery, spanAt(tier, a) * tier.row - 0.4)

    as.slice(0, -1).forEach((a0, i) => {
      const a1 = as[i + 1]!
      const middle = (a0 + a1) / 2
      const open = isMouth(middle)
      const rows = spanAt(tier, middle)
      const u: P2 = [a0 / length, a1 / length]
      for (let r = 0; r < rows; r++) {
        if (open && r >= m0 && r < m1) continue
        step(tier.key, r, u, (d, y) => [p(a0, (r + d) * tier.row, yAt(r - 1 + y)), p(a1, (r + d) * tier.row, yAt(r - 1 + y))], face)
      }
      for (const [r0, r1] of open ? [[0, m0], [m1, rows]] as const : [[0, rows]] as const) {
        const [a, b, c, d] = [p(a0, r0 * tier.row, yAt(r0)), p(a1, r0 * tier.row, yAt(r0)), p(a1, r1 * tier.row, yAt(r1 - 1)), p(a0, r1 * tier.row, yAt(r1 - 1))]
        soup(a, b, c, a, c, d)
      }
      // Ribbed underside, one rib to a row.
      for (let r = 0; r < rows; r++) {
        if (open && r >= m0 - 1 && r < m1) continue
        const y = yAt(r) - under
        quad(frame, p(a0, r * tier.row, y), p(a1, r * tier.row, y), p(a1, (r + 1) * tier.row, y), p(a0, (r + 1) * tier.row, y), DOWN, raw)
        quad(frame, p(a0, (r + 1) * tier.row, y - 0.12), p(a1, (r + 1) * tier.row, y - 0.12), p(a1, (r + 1) * tier.row, y + tier.rise), p(a0, (r + 1) * tier.row, y + tier.rise), back, raw)
      }
      if (open) {
        const [b0, b1] = [m0 * tier.row, m1 * tier.row]
        quad(frame, p(a0, b0 - 0.02, floor), p(a1, b0 - 0.02, floor), p(a1, b1, floor), p(a0, b1, floor), UP, PAINT.concrete, undefined, true)
        quad(frame, p(a0, b0 - tier.row, floor - 0.4), p(a1, b0 - tier.row, floor - 0.4), p(a1, b1, floor - 0.4), p(a0, b1, floor - 0.4), DOWN, raw)
        for (const [a, o] of [[a0, right], [a1, minus(right)]] as const)
          for (const n of [o, minus(o)]) quad(frame, p(a, b0, floor), p(a, b1, floor), p(a, b1, yAt(m1) + 0.75), p(a, b0, yAt(m0) + 0.75), n, n === o ? PAINT.red : PAINT.deep, undefined, n === o)
        wall(g(a0, b1), g(a1, b1), floor + 2.15, yAt(m1) + 0.75, [face[0], face[2]], PAINT.red, true)
        wall(g(a0, b1), g(a1, b1), yAt(m1) - 0.1, yAt(m1) + 0.75, [back[0], back[2]], PAINT.black)
        railing(p(a0, b1, yAt(m1) + 0.75), p(a1, b1, yAt(m1) + 0.75), 0.35, PAINT.black)
      }
      // Front lip and back parapet.
      const lip = tier.y0 + 0.4
      wall(g(a0, -0.2), g(a1, -0.2), tier.y0 - 1, lip, [face[0], face[2]], PAINT.black, true)
      wall(g(a0, 0), g(a1, 0), tier.y0, lip, [back[0], back[2]], PAINT.black)
      slab([g(a0, -0.2), g(a1, -0.2), g(a1, 0), g(a0, 0)], lip, true, PAINT.black)
      slab([g(a0, -0.2), g(a1, -0.2), g(a1, 0.3), g(a0, 0.3)], tier.y0 - 1, false, raw)
      railing(p(a0, -0.1, lip), p(a1, -0.1, lip), 0.6, PAINT.black)
      const end = rows * tier.row
      const [base, high] = [yAt(rows - 1), yAt(rows - 1) + 1.35]
      const span = tier.spans.findIndex(([to]) => middle < to)
      const [s0, s1] = [tier.spans[span - 1]?.[0] ?? 0, tier.spans[span]![0]]
      if (s1 - s0 === widest) quad(bowl, p(a0, end, base), p(a1, end, base), p(a1, end, high), p(a0, end, high), face, '#ffffff', [(a0 - s0) / widest, crown[0], (a1 - s0) / widest, crown[1]], true)
      else wall(g(a0, end), g(a1, end), base, high, [face[0], face[2]], PAINT.black, true)
      wall(g(a0, end + 0.2), g(a1, end + 0.2), base - 1, high, [back[0], back[2]], messi ? PAINT.soot : PAINT.concrete)
      slab([g(a0, end), g(a1, end), g(a1, end + 0.2), g(a0, end + 0.2)], high, true, PAINT.black)

      // Gallery behind the vomitories.
      const deep = depthAt(middle)
      const start = m1 * tier.row
      const reach = shaft(middle) ? MESSI_STAIRS.b[0] : deep
      slab([g(a0, start), g(a1, start), g(a1, reach), g(a0, reach)], floor, true, PAINT.concrete, true)
      slab([g(a0, start), g(a1, start), g(a1, reach), g(a0, reach)], floor - 0.3, false, raw)
      if (reach < deep) wall(g(a0, reach), g(a1, reach), floor - 0.3, floor, [back[0], back[2]], raw)
      wall(g(a0, deep), g(a1, deep), floor - 0.3, floor, [back[0], back[2]], raw)
      wall(g(a0, start), g(a1, start), floor - 0.3, floor, [face[0], face[2]], raw)
      if (!open) wall(g(a0, start), g(a1, start), floor, yAt(m1) - under, [back[0], back[2]], raw, true)
      const cuts = tier.stairs.map((s) => [s.a - 4.3, s.a + 4.3] as const).filter(([x, y]) => x < a1 && y > a0)
      let at = a0
      for (const [x, y] of [...cuts, [a1, a1] as const]) {
        if (Math.min(x, a1) - at > 0.05) railing(p(at, deep - 0.05, floor), p(Math.min(x, a1), deep - 0.05, floor), 1.05, PAINT.black)
        at = Math.max(at, y)
      }
    })
    // Where the back steps, a parapet runs down the side of the taller part; the same closes both ends.
    const sides: [number, number, number, P3][] = [[0, 0, spanAt(tier, 0.1), minus(right)], [length, 0, spanAt(tier, length - 0.1), right]]
    tier.spans.slice(0, -1).forEach(([to, rows], i) => {
      const next = tier.spans[i + 1]![1]
      sides.push(next > rows ? [to, rows, next, minus(right)] : [to, next, rows, right])
      // The gallery is closed where it steps, too.
      const [d0, d1] = [depthAt(to - 0.1), depthAt(to + 0.1)]
      if (Math.abs(d0 - d1) > 0.1) railing(p(to, Math.min(d0, d1), floor), p(to, Math.max(d0, d1), floor), 1.05, PAINT.black)
    })
    for (const a of [0.05, length - 0.05]) railing(p(a, m1 * tier.row, floor), p(a, depthAt(a), floor), 1.05, PAINT.black)
    for (const [a, r0, r1, out] of sides)
      for (let r = r0; r < r1; r++) {
        const q = (b: number, y: number): P3 => p(a, b, y)
        const [b0, b1] = [r * tier.row, (r + 1) * tier.row]
        quad(frame, q(b0, yAt(r) - 1), q(b1, yAt(r) - 1), q(b1, yAt(r) + 1.15), q(b0, yAt(r) + 0.95), out, messi ? PAINT.precast : PAINT.concrete)
        quad(frame, q(b0, yAt(r) - 0.1), q(b1, yAt(r) - 0.1), q(b1, yAt(r) + 1.15), q(b0, yAt(r) + 0.95), minus(out), PAINT.black, undefined, true)
      }
    if (tier.shoulders)
      for (const a of [5.4, length - 4.8]) {
        const rows = spanAt(tier, a)
        const y = yAt(rows - 1)
        board('shoulder', g(a - 2.6, rows * tier.row - 0.03), g(a + 2.6, rows * tier.row - 0.03), y + 0.15, y + 1.3, [face[0], face[2]])
      }
    // Barriers on the open benches.
    for (let r = 3; r < tallest(tier) - 1; r += 4)
      for (let a = 2.5 + (r % 8 === 3 ? 0 : 2.6); a < length - 2; a += 5.6) {
        if (r >= spanAt(tier, a - 1.2) - 1 || r >= spanAt(tier, a + 1.2) - 1 || (r >= m0 - 1 && r <= m1 && tier.vomitories.some((x) => Math.abs(x - a) < 3.2))) continue
        const [b, y] = [(r + 0.15) * tier.row, yAt(r)]
        rail(p(a - 1.1, b, y + 0.95), p(a + 1.1, b, y + 0.95), 0.06, PAINT.black)
        for (const s of [-1.1, 1.1]) rail(p(a + s, b, y), p(a + s, b, y + 0.95), 0.055, PAINT.black)
      }

    // Frames.
    const soffit = (b: number): number => tier.y0 + (tier.rise * b) / tier.row - under - 0.35
    const base = maxi ? 8.9 : 0
    for (let k = 0; k < tier.frames; k++) {
      const a = 0.35 + ((length - 0.7) * k) / (tier.frames - 1)
      const near = Math.min(spanAt(tier, a - 0.2), spanAt(tier, a + 0.2)) * tier.row
      const end = Math.max(spanAt(tier, a - 0.2), spanAt(tier, a + 0.2)) * tier.row
      const [front] = tier.columns
      const rear = Math.min(tier.columns[1], near - 1.4)
      // The raker, deeper between the columns than at its tips.
      beam(p(a, 0.1, soffit(0.1) + 0.15), p(a, front, soffit(front) - 0.2), 0.45, 0.8, raw)
      beam(p(a, front, soffit(front) - 0.2), p(a, rear, soffit(rear) - 0.2), 0.45, 1.15, raw)
      beam(p(a, rear, soffit(rear) - 0.2), p(a, end - 0.05, soffit(end) + 0.1), 0.45, 0.8, raw)
      const post = (b: number): void => {
        const [y, w] = [soffit(b) - 0.4, messi ? 0.65 : 0.55]
        if (maxi) beam(p(a, b, 0), p(a, b, base), 0.75, 0.75, PAINT.red, true)
        beam(p(a, b, base), p(a, b, y), w, w, raw, true)
      }
      post(front)
      post(rear)
      if (maxi && k % 2 === 0) beam(p(a, rear, base + 2), p(a, end - 1.6, soffit(end - 1.6) - 0.1), 0.35, 0.5, raw)
      if (!messi) beam(p(a, front, floor - 0.55), p(a, rear, floor - 0.55), 0.4, 0.65, raw)
      if (k === tier.frames - 1) continue
      const next = 0.35 + ((length - 0.7) * (k + 1)) / (tier.frames - 1)
      const rear2 = Math.min(tier.columns[1], Math.min(spanAt(tier, next - 0.2), spanAt(tier, next + 0.2)) * tier.row - 1.4)
      if (messi) continue
      beam(p(a, front, floor - 0.55), p(next, front, floor - 0.55), 0.3, 0.55, raw)
      beam(p(a, rear, floor - 0.55), p(next, rear2, floor - 0.55), 0.35, 0.6, raw)
    }

    // Dog-leg stairs from the street to the gallery.
    for (const { a: middle, flights } of tier.stairs) {
      const from = depthAt(middle)
      const q = (b: number, y: number, a: number): P3 => p(middle + a, from + b, y)
      const rise = floor / flights
      const run = 2.7
      const [paint, belly] = maxi ? [PAINT.black, PAINT.red] : [raw, raw]
      for (let i = 0; i < flights; i++) {
        const [b0, b1] = i % 2 ? [0.3, 2.4] : [2.6, 4.7]
        const [a0, a1] = i % 2 ? [run, -run] : [-run, run]
        const [y0, y1] = [i * rise, (i + 1) * rise]
        soup(q(b0, y0, a0), q(b1, y0, a0), q(b1, y1, a1), q(b0, y0, a0), q(b1, y1, a1), q(b0, y1, a1))
        for (let s = 0; s < 12; s++) {
          const [c, d] = [a0 + ((a1 - a0) * s) / 12, a0 + ((a1 - a0) * (s + 1)) / 12]
          const y = y0 + ((y1 - y0) * (s + 1)) / 12
          quad(frame, q(b0, y, c), q(b1, y, c), q(b1, y, d), q(b0, y, d), UP, PAINT.concrete)
          const toward = Math.sign(c - d)
          quad(frame, q(b0, y - rise / 12, c), q(b1, y - rise / 12, c), q(b1, y, c), q(b0, y, c), [right[0] * toward, 0, right[2] * toward], PAINT.precast)
        }
        quad(frame, q(b0, y0 - 0.25, a0), q(b1, y0 - 0.25, a0), q(b1, y1 - 0.25, a1), q(b0, y1 - 0.25, a1), DOWN, belly)
        for (const [b, s] of [[b0, -1], [b1, 1]] as const) {
          const o: P3 = [back[0] * s, 0, back[2] * s]
          for (const n of [o, minus(o)]) quad(frame, q(b, y0 - 0.25, a0), q(b, y1 - 0.25, a1), q(b, y1 + 0.05, a1), q(b, y0 + 0.05, a0), n, paint)
          for (const h of [0.55, 1]) beam(q(b, y0 + h, a0), q(b, y1 + h, a1), 0.05, 0.05, PAINT.black)
          for (let k = 0; k <= 4; k++) rail(q(b, y0 + ((y1 - y0) * k) / 4, a0 + ((a1 - a0) * k) / 4), q(b, y0 + ((y1 - y0) * k) / 4 + 1, a0 + ((a1 - a0) * k) / 4), 0.05, PAINT.black)
        }
        const s = Math.sign(a1)
        const [l0, l1] = [s * run, s * (run + 1.55)]
        const inner = i % 2 ? -0.05 : 0.3
        const corners: [P2, P2, P2, P2] = [g(middle + l0, from + inner), g(middle + l0, from + 4.8), g(middle + l1, from + 4.8), g(middle + l1, from + inner)]
        slab(corners, y1, true, PAINT.concrete, true)
        slab(corners, y1 - 0.25, false, belly)
        wall(corners[1], corners[2], y1 - 0.25, y1, [back[0], back[2]], paint)
        wall(corners[2], corners[3], y1 - 0.25, y1, [right[0] * s, right[2] * s], paint)
        railing(q(inner, y1, l1), q(4.8, y1, l1), 1.05, PAINT.black)
        railing(q(4.8, y1, l1), q(4.8, y1, l0), 1.05, PAINT.black)
      }
      // The gallery's own edge is closed where nothing arrives, above the lower flights.
      railing(q(0, floor, -run + 0.1), q(0, floor, 4.3), 1.05, PAINT.black)
      for (const a of [-4.35, 4.35]) for (const b of [0.15, 4.85]) beam(q(b, 0, a), q(b, floor, a), 0.35, 0.35, maxi ? PAINT.red : raw, true)
    }
  }

  messiBuilding(kit, UPPERS.find((t) => t.key === 'messi')!)

  // ---- Banner under the Messi tier, as on every match day ----
  {
    const [v0, v1] = strips('banner')
    for (let k = 0; k < 30; k++) {
      const [s, t] = [k / 30, (k + 1) / 30]
      const e = (x: number): number => -38 + 66 * x
      const sag = (x: number): number => 0.12 * Math.sin(x * Math.PI * 10) ** 2
      quad(bowl, [e(s), 8.45 + sag(s), 68.62], [e(t), 8.45 + sag(t), 68.62], [e(t), 9.98, 68.7], [e(s), 9.98, 68.7], [0, 0, -1], '#ffffff', [s, v0, t, v1])
    }
  }

  // ---- Street front of the Maxi Rodríguez tier: red and black base, tall banners, lettered strip and white doors ----
  {
    const e = 81.6
    for (let k = 0; k <= 7; k++) {
      const n = 21 - (44.7 * k) / 7
      beam([e, 0, n], [e, 9, n], 0.9, 0.9, PAINT.red, true)
      if (k === 7) continue
      const next = n - 44.7 / 7
      for (const y of [3.1, 8.75]) beam([e, y, n], [e, y, next], 0.7, 0.6, PAINT.red)
      const door = k === 0 || k === 2 || k === 4
      wall([e - 0.3, n], [e - 0.3, next], door ? 2.6 : 0, 9, [1, 0], PAINT.black, true)
      const m = (n + next) / 2
      board(k % 2 ? 'bannerBlack' : 'bannerRed', [e + 0.12, m - 1.25], [e + 0.12, m + 1.25], 4.45, 8.42, [1, 0])
      if (door) {
        for (const s of [-1, 1]) wall([e - 0.28, m + s * 1.3], [e - 0.28, m + s * 3.1], 0, 2.6, [1, 0], PAINT.black, true)
        for (const s of [-1, 1]) box(e - 0.34, e - 0.2, 0, 2.6, m + s * 1.3 - 0.08, m + s * 1.3 + 0.08, PAINT.white)
      } else for (const s of [-1.5, 0, 1.5]) wall([e - 0.26, m + s - 0.6], [e - 0.26, m + s + 0.6], 0.05, 2.35, [1, 0], PAINT.white)
    }
    board('strip', [e + 0.47, -23.4], [e + 0.47, 20.7], 2.8, 3.45, [1, 0])
    for (const [d, n] of [['1A', 17.5], ['1B', 9.6], ['1C', 4], ['1D', -8.7]] as const) board('door' + d, [e + 0.42, n - 0.42], [e + 0.42, n + 0.42], 3.5, 4.34, [1, 0])
    // End towers: concrete with breeze-block lattices over red legs.
    for (const [n0, n1, e1] of [[33.6, 36, 72.6], [-36, -33.8, 72]] as const) {
      box(66.4, e1, 5.4, 15, n0, n1, PAINT.concrete)
      for (const x of [66.7, e1 - 0.3]) for (const n of [n0 + 0.3, n1 - 0.3]) beam([x, 0, n], [x, 5.4, n], 0.7, 0.7, PAINT.red, true)
      for (const [n, s] of [[n0 - 0.02, -1], [n1 + 0.02, 1]] as const)
        for (const y of [6.4, 10.4]) for (let r = 0; r < 9; r++) for (let c = 0; c < 4; c++) wall([67.3 + c * 0.32, n], [67.52 + c * 0.32, n], y + r * 0.33, y + r * 0.33 + 0.22, [0, s], PAINT.black)
    }
  }
  // Red frame with sheet-metal panels along the foot of the Maradona tier.
  for (let k = 0; k < 11; k++) {
    const [e0, e1] = [36 - 6.5 * k, 36 - 6.5 * (k + 1)]
    const n = -79.9
    const gate = k === 4 || k === 6
    beam([e0, 0, n], [e0, 4.4, n], 0.55, 0.55, PAINT.red, true)
    beam([e0, 4.2, n], [e1, 4.2, n], 0.5, 0.5, PAINT.red)
    if (!gate) {
      wall([e0, n], [e1, n], 0, 4, [0, -1], PAINT.black, true)
      wall([e0, n + 0.1], [e1, n + 0.1], 0, 4, [0, 1], PAINT.soot)
      rail([(e0 + e1) / 2, 0.1, n - 0.03], [(e0 + e1) / 2, 4, n - 0.03], 0.06, PAINT.soot)
    } else board('door3', [(e0 + e1) / 2 + 0.6, n - 0.3], [(e0 + e1) / 2 - 0.6, n - 0.3], 4.5, 5.7, [0, -1])
  }

  viseraStand(kit)
  boxes(kit)
  pitchside(kit)

  // ---- Floodlight towers: a black tube with a tilted head turned to the pitch ----
  for (const [e, n] of TOWERS) {
    const l = Math.hypot(e, n)
    const [fe, fn] = [-e / l, -n / l]
    const [se, sn] = [-fn, fe]
    const q = (side: number, y: number, ahead = 0): P3 => [e + se * side + fe * ahead, y, n + sn * side + fn * ahead]
    beam(q(0, 0), q(0, 14), 1.15, 1.15, PAINT.black, true)
    beam(q(0, 14), q(0, 27), 0.9, 0.9, PAINT.black)
    beam(q(0, 27), q(0, TOWER_HEIGHT), 0.65, 0.65, PAINT.black)
    for (const y of [TOWER_HEIGHT - 9.6, TOWER_HEIGHT - 8.6]) beam(q(-1.6, y), q(1.6, y), 1.6, 0.08, PAINT.soot)
    for (let r = 0; r < 8; r++) {
      const [y, ahead] = [TOWER_HEIGHT - 6.6 + r * 0.95, 0.9 - r * 0.16]
      beam(q(-2.9, y, ahead - 0.3), q(2.9, y, ahead - 0.3), 0.12, 0.12, PAINT.soot)
      for (let k = 0; k < 7; k++) lamps.push({ position: toWorld(...q(-2.55 + k * 0.85, y + 0.4, ahead)), yaw: heading(fe, fn), scale: [0.6, 0.58, 0.28], color: '#fff6dc' })
    }
    for (const s of [-2.9, 0, 2.9]) beam(q(s, TOWER_HEIGHT - 7, 0.75), q(s, TOWER_HEIGHT + 1, -0.5), 0.16, 0.16, PAINT.soot)
  }

  // ---- LED screens in both east corners ----
  for (const s of [1, -1]) {
    const [e, n] = [62.4, s > 0 ? 56 : -56]
    const l = Math.hypot(e, n)
    const [oe, on] = [e / l, n / l]
    const q = (side: number, y: number, b = 0): P3 => [e - on * side + oe * b, y, n + oe * side + on * b]
    for (const k of [-2.4, 2.4]) beam(q(k, 0, 0.6), q(k, 13.4, 0.6), 0.3, 0.3, PAINT.black, true)
    beam(q(0, 9.6, 0.3), q(0, 13.4, 0.3), 5.6, 0.35, PAINT.black)
  }

  colosoClub(kit)
  return {
    bowl: bowl.buffers(), frame: frame.buffers(), signs: signs.buffers(), glass: kit.glass.buffers(), chain: chain.buffers(), bars: bars.buffers(),
    rails: kit.rails, lamps, toWorld, heading, collider: kit.collider(),
  }
}

/** Screens face the centre of the pitch; the component hangs the picture. */
/** Lit shield hung in the middle of the visor's fascia, taller than its boards. */
export const BADGE = { e: -54.95, y: 11.55, n: 0, width: 1.9, height: 2.3 }

export const SCREENS = [1, -1].map((s) => {
  const [e, n] = [62.4, s * 56]
  const l = Math.hypot(e, n)
  return { e: e - (e / l) * 0.1, n: n - (n / l) * 0.1, y: 11.5, face: [-e / l, -n / l] as P2 }
})

/** Floors, back front and stairs of the Messi tier. */
function messiBuilding(kit: ColosoKit, tier: Upper): void {
  const { frame, quad, beam, wall, rail, railing, board, wire, chain, bars, slab, pane, solid, toWorld } = kit
  const M = MESSI_STAIRS
  const raw = PAINT.precast
  const dark = '#24262b'
  const length = lengthOf(tier)
  const floor = floorOf(tier)
  const [front, rear] = tier.columns
  const p = (a: number, b: number, y: number): P3 => [tier.origin[0] + a, y, tier.origin[1] + b]
  const g = (a: number, b: number): P2 => [tier.origin[0] + a, tier.origin[1] + b]
  const [north, south]: [P2, P2] = [[0, 1], [0, -1]]
  const col = (k: number): number => 0.35 + ((length - 0.7) * k) / (tier.frames - 1)
  const [y1, y2] = M.floors
  const eaves = tier.y0 + (tier.rise * rear) / tier.row - 1.7
  const ramp = (a: P3, b: P3, c: P3, d: P3): void => void solid.push(...[a, b, c, a, c, d].flatMap((q) => [...toWorld(...q)]))

  // Slabs: the lower one in the middle bays only, the second along the whole building.
  for (const [y, k0, k1] of [[y1, 3, 9], [y2, 0, 12]] as [number, number, number][])
    for (let k = k0; k < k1; k++) {
      const [a0, a1] = [col(k) - (k ? 0 : 0.3), col(k + 1) + (k === 11 ? 0.3 : 0)]
      slab([g(a0, front - 0.3), g(a1, front - 0.3), g(a1, rear), g(a0, rear)], y, true, PAINT.concrete, true)
      slab([g(a0, front - 0.3), g(a1, front - 0.3), g(a1, rear), g(a0, rear)], y - 0.3, false, raw)
      wall(g(a0, rear), g(a1, rear), y - 0.3, y, north, raw)
      railing(p(a0, front - 0.25, y), p(a1, front - 0.25, y), 1.05, PAINT.steel)
    }
  for (let k = 0; k <= 12; k++) {
    // Beams at every floor, and the short front supports on the crest of the old terrace.
    for (const y of [...(k > 2 && k < 10 ? [y1] : []), y2, floor]) beam(p(col(k), front, y - 0.62), p(col(k), rear, y - 0.62), 0.4, 0.65, raw)
    const foot = tier.y0 + tier.rise * 2.8 - 1.3
    beam(p(col(k), 2, 6), p(col(k), 2, foot), 0.45, 0.45, raw, true)
    beam(p(col(k), 2, foot - 0.4), p(col(k), front, floor - 0.62), 0.35, 0.5, raw)
    if (k === 12) continue
    for (const y of [y2, floor]) for (const b of [front, rear]) beam(p(col(k), b, y - 0.55), p(col(k + 1), b, y - 0.55), 0.35, 0.6, raw)
    beam(p(col(k), rear, eaves), p(col(k + 1), rear, eaves), 0.35, 0.6, raw)
  }
  // Braces: high end first. The same on both halves of the building.
  for (const [i, j, high, low] of [[3, 4, y2 - 0.6, 0.5], [3, 4, floor - 0.6, y2 + 0.3], [3, 4, eaves - 0.3, floor + 0.3], [1, 0, floor - 0.6, y2 + 0.3], [1, 0, eaves - 0.3, floor + 0.3]] as const)
    for (const side of [(k: number) => k, (k: number) => 12 - k]) beam(p(col(side(i)), rear, high), p(col(side(j)), rear, low), 0.35, 0.5, raw)

  // Back front, second floor: blockwork in the end bays and beside the stairs, washrooms with grilles in the middle.
  for (let k = 0; k < 12; k++) {
    const [a0, a1] = [col(k) + 0.33, col(k + 1) - 0.33]
    const b = rear - 0.1
    if ([0, 3, 4, 7, 8, 11].includes(k)) for (const o of [north, south]) wall(g(a0, b), g(a1, b), y2, floor - 0.85, o, PAINT.white, o === north)
    else if (k === 5 || k === 6) {
      for (const o of [north, south]) {
        wall(g(a0, b), g(a1, b), y2, y2 + 1.5, o, PAINT.white, o === north)
        wall(g(a0, b), g(a1, b), floor - 1.4, floor - 0.85, o, PAINT.white)
      }
      pane(g(a0, b - 0.3), g(a1, b - 0.3), y2 + 1.5, floor - 1.4, north)
      wire(bars, p(a0, b, y2 + 1.5), p(a1, b, y2 + 1.5), floor - 2.9 - y2, false)
    } else if (k === 2 || k === 9) railing(p(col(k), b, y2), p(col(k + 1), b, y2), 1.05, PAINT.steel)
    // Ground floor, against the old stand.
    if (k > 2 && k < 9) for (const x of [0.3, 0.7]) wire(chain, p(a0 + (a1 - a0) * (x - 0.3) / 0.8, front, 0), p(a0 + (a1 - a0) * (x + 0.2) / 0.9, front, 0), 2.2, false)
  }
  for (const a of [0.1, length - 0.1]) railing(p(a, front, y2), p(a, rear, y2), 1.05, PAINT.steel)
  // End walls of the second floor.
  for (const [a, o] of [[col(0), -1], [col(12), 1]] as const) for (const s of [o, -o]) quad(frame, p(a, front, y2), p(a, rear, y2), p(a, rear, floor - 0.9), p(a, front, floor - 0.9), [s, 0, 0], PAINT.white)
  // Kiosks and washrooms on the gallery, between the vomitories: cream walls under the terrace.
  for (const o of [north, south]) {
    const b = o === north ? rear - 0.35 : front + 1.2
    for (let k = 4; k < 8; k++) {
      const [a0, a1] = [col(k) + 0.3, col(k + 1) - 0.3]
      wall(g(a0, b), g(a1, b), floor, floor + 2.3, o, o === north ? PAINT.white : '#d8c890', true)
      pane(g(a0 + 1, b + o[1] * 0.02), g(a1 - 1, b + o[1] * 0.02), floor + 1.1, floor + 2, o)
    }
  }
  for (const [a, o] of [[col(4) + 0.3, -1], [col(8) - 0.3, 1]] as const) quad(frame, p(a, front + 1.2, floor), p(a, rear - 0.35, floor), p(a, rear - 0.35, floor + 2.3), p(a, front + 1.2, floor + 2.3), [o, 0, 0], PAINT.white, undefined, true)
  slab([g(col(4) + 0.3, front + 1.2), g(col(8) - 0.3, front + 1.2), g(col(8) - 0.3, rear - 0.35), g(col(4) + 0.3, rear - 0.35)], floor + 2.3, true, raw)

  // Inner flights, from the second floor to the gallery, between sloping concrete parapets.
  for (const [foot, head] of M.shafts) {
    const [b0, b1] = M.b
    const steps = 24
    const [rise, s] = [floor - y2, Math.sign(head - foot)]
    ramp(p(foot, b0, y2), p(foot, b1, y2), p(head, b1, floor), p(head, b0, floor))
    for (let k = 0; k < steps; k++) {
      const [c, d] = [foot + ((head - foot) * k) / steps, foot + ((head - foot) * (k + 1)) / steps]
      const y = y2 + (rise * (k + 1)) / steps
      quad(frame, p(c, b0, y), p(d, b0, y), p(d, b1, y), p(c, b1, y), UP, PAINT.white)
      quad(frame, p(c, b0, y - rise / steps), p(c, b1, y - rise / steps), p(c, b1, y), p(c, b0, y), [-s, 0, 0], raw)
    }
    quad(frame, p(foot, b0, y2 - 0.2), p(head, b0, floor - 0.35), p(head, b1, floor - 0.35), p(foot, b1, y2 - 0.2), DOWN, raw)
    for (const b of [b0, b1]) for (const o of [1, -1]) quad(frame, p(foot, b, y2), p(head, b, floor - 0.3), p(head, b, floor + 1), p(foot, b, y2 + 1), [0, 0, o], raw, undefined, o > 0)
    // The hole in the gallery is railed; the stair arrives at its inner end.
    railing(p(foot, b0, floor), p(foot, rear, floor), 1.05, PAINT.steel)
    railing(p(foot, b0 - 0.05, floor), p(head, b0 - 0.05, floor), 1.05, PAINT.steel)
  }

  // Outer stairs: black steel, two concrete lanes, mesh on both sides and a double handrail in the middle.
  M.at.forEach((middle, i) => {
    const drop = y2 / M.flights
    const sides = [-M.half, 0, M.half]
    const q = (a: number, b: number, y: number): P3 => p(middle + a, b, y)
    /** One stretch from b0 to b1, going down from h0 to h1. */
    const stretch = (b0: number, b1: number, h0: number, h1: number): void => {
      ramp(q(-M.half, b0, h0), q(M.half, b0, h0), q(M.half, b1, h1), q(-M.half, b1, h1))
      quad(frame, q(-M.half, b0, h0 - 0.28), q(M.half, b0, h0 - 0.28), q(M.half, b1, h1 - 0.28), q(-M.half, b1, h1 - 0.28), DOWN, dark)
      const steps = h0 === h1 ? 1 : 10
      for (let k = 0; k < steps; k++) {
        const [c, d] = [b0 + ((b1 - b0) * k) / steps, b0 + ((b1 - b0) * (k + 1)) / steps]
        const y = h0 + ((h1 - h0) * k) / steps
        const next = h0 + ((h1 - h0) * (k + 1)) / steps
        quad(frame, q(-M.half, c, y), q(M.half, c, y), q(M.half, d, y), q(-M.half, d, y), UP, PAINT.white)
        if (y > next) quad(frame, q(-M.half, d, next), q(M.half, d, next), q(M.half, d, y), q(-M.half, d, y), [0, 0, 1], PAINT.concrete)
      }
      for (const a of sides) beam(q(a, b0, h0 - 0.2), q(a, b1, h1 - 0.2), 0.16, 0.42, dark)
      for (const a of [-M.half, M.half]) {
        wire(chain, q(a, b0, h0), q(a, b1, h1), 1.4)
        for (const h of [0.08, 0.72, 1.4]) beam(q(a, b0, h0 + h), q(a, b1, h1 + h), 0.05, 0.05, PAINT.black)
        const posts = Math.max(2, Math.round((b1 - b0) / 1.25))
        for (let k = 0; k <= posts; k++) {
          const [b, y] = [b0 + ((b1 - b0) * k) / posts, h0 + ((h1 - h0) * k) / posts]
          rail(q(a, b, y), q(a, b, y + 1.4), 0.06, PAINT.black)
        }
      }
      for (const h of [0.6, 1]) beam(q(0, b0, h0 + h), q(0, b1, h1 + h), 0.05, 0.05, PAINT.black)
      for (const b of [b0, (b0 + b1) / 2]) rail(q(0, b, h0 + ((h1 - h0) * (b - b0)) / (b1 - b0)), q(0, b, h0 + ((h1 - h0) * (b - b0)) / (b1 - b0) + 1), 0.05, PAINT.black)
    }
    let b = rear
    let y: number = y2
    stretch(b, b + M.top, y, y)
    b += M.top
    const trestle = (at: number, under: number): void => {
      if (under < 1) return
      for (const a of [-M.half + 0.2, 0, M.half - 0.2]) beam(q(a, at, 0), q(a, at, under), 0.32, 0.32, dark, true)
      beam(q(-M.half, at, under), q(M.half, at, under), 0.3, 0.36, dark)
      if (under > 5) beam(q(-M.half + 0.2, at, under / 2), q(M.half - 0.2, at, under / 2), 0.24, 0.24, dark)
    }
    trestle(rear + 1.2, y - 0.45)
    trestle(b - 0.15, y - 0.45)
    if (y > 5) for (const a of [-M.half + 0.2, M.half - 0.2]) beam(q(a, rear + 1.2, y / 2), q(a, b, y / 2), 0.24, 0.24, dark)
    for (let k = 0; k < M.flights; k++) {
      stretch(b, b + M.run, y, y - drop)
      ;[b, y] = [b + M.run, y - drop]
      if (k === M.flights - 1) break
      stretch(b, b + M.rest, y, y)
      trestle(b + 0.15, y - 0.45)
      trestle(b + M.rest - 0.15, y - 0.45)
      b += M.rest
    }
    // Gate at the foot, with its number.
    for (const a of sides) beam(q(a, b + 0.5, 0), q(a, b + 0.5, 3.3), 0.2, 0.2, PAINT.red, true)
    beam(q(-M.half - 0.1, b + 0.5, 3.1), q(M.half + 0.1, b + 0.5, 3.1), 0.25, 0.9, PAINT.black)
    const door = i ? 'door7B' : 'door7A'
    board(door, g(middle + 0.45, b + 0.66), g(middle - 0.45, b + 0.66), 2.68, 3.52, north)
  })
}

/** The 1929 stand: concrete visor on radial beams, strip of boxes over the street, stairs, bar. */
function viseraStand(kit: ColosoKit): void {
  const { frame, quad, beam, box, wall, rail, railing, board, pane, solid, toWorld } = kit
  const ring = RINGS.find((r) => r.key === 'visera')!
  const plan = planOf(ring.stations)
  const at = (u: number, d: number, y: number): P3 => {
    const [e, n] = plan.at(u, d)
    return [e, y, n]
  }
  const top = ring.y0 + ring.rise * (ring.rows[1] - 1)
  const roof = (d: number): number => 11.4 - 1.5 * d
  // Centred on two of the bays below, which are left open for them.
  const landings = [15.4, -12.2]
  const count = 26
  for (let k = 0; k < count; k++) {
    const [u0, u1] = [k / count, (k + 1) / count]
    const [f, g] = [plan.at((u0 + u1) / 2, 0), plan.at((u0 + u1) / 2, 1)]
    const l = Math.hypot(g[0] - f[0], g[1] - f[1])
    const back: P2 = [(g[0] - f[0]) / l, (g[1] - f[1]) / l]
    const inward: P2 = [-back[0], -back[1]]
    // Roof slab: white above, bare concrete below, a painted board along its front.
    quad(frame, at(u0, -0.03, roof(0)), at(u1, -0.03, roof(0)), at(u1, 0.92, roof(0.92)), at(u0, 0.92, roof(0.92)), [0, 1, 0], PAINT.roof, undefined, true)
    quad(frame, at(u0, -0.03, roof(0) - 0.28), at(u1, -0.03, roof(0) - 0.28), at(u1, 0.92, roof(0.92) - 0.28), at(u0, 0.92, roof(0.92) - 0.28), [0, -1, 0], PAINT.concrete)
    const [r0, r1] = [plan.at(u0, -0.03), plan.at(u1, -0.03)]
    wall(r0, r1, roof(0) - 0.3, roof(0) + 0.55, inward, PAINT.black)
    wall(r0, r1, roof(0), roof(0) + 0.55, back, PAINT.roof)
    // Upstand beams, tallest at the back and fading towards the front.
    for (const [u, w] of [[u0, 1], ...(k === count - 1 ? [[u1, 1]] : [])] as [number, number][]) {
      beam(at(u, 0.9, roof(0.9) + 0.35 * w), at(u, 0.25, roof(0.25) + 0.05), 0.22, 0.75, PAINT.roof)
      if (k % 2 === 0) beam(at(u, ring.depth + 0.02, top), at(u, ring.depth + 0.02, roof(ring.depth) - 0.25), 0.4, 0.4, PAINT.red, true)
    }
    // Back of the stand: red wall behind the walkway, then the boxes over the street.
    const [m, n] = [plan.at(u0, 0.88), plan.at(u1, 0.88)]
    const middle = plan.at((u0 + u1) / 2, 1)[1]
    const door = landings.some((x) => Math.abs(x - middle) < 2.3)
    wall(m, n, door ? top + 2.2 : top, roof(0.88) - 0.25, inward, k % 3 ? PAINT.red : PAINT.black, true)
    const [o0, o1] = [plan.at(u0, 1), plan.at(u1, 1)]
    const [w0, w1] = [plan.at(u0, 0.92), plan.at(u1, 0.92)]
    // Street side, bottom to top: black wall, red gallery on brackets, white strip of windows.
    const span = Math.abs(middle) < 11
    if (span) {
      // Open bay on black columns: the way in to the dressing rooms.
      for (const u of [u0, (u0 + u1) / 2]) beam(at(u, 0.92, 0), at(u, 0.92, 5), 0.55, 0.55, PAINT.black, true)
      wall(plan.at(u0, 0.7), plan.at(u1, 0.7), 0, 5, back, k % 2 ? PAINT.deep : PAINT.soot, true)
      quad(frame, at(u0, 0.7, 5), at(u1, 0.7, 5), at(u1, 0.92, 5), at(u0, 0.92, 5), [0, -1, 0], PAINT.white)
      wall(w0, w1, 4.4, 5.1, back, PAINT.black)
    } else {
      wall(w0, w1, 0, 5.1, back, PAINT.black, true)
      beam(at(u0, 0.925, 0), at(u0, 0.925, 5), 0.4, 0.3, PAINT.soot)
      const mix = (t: number, o = 0.05): P2 => [w0[0] + (w1[0] - w0[0]) * t + back[0] * o, w0[1] + (w1[1] - w0[1]) * t + back[1] * o]
      // Seen from the street the left side is the north.
      const sheet = (key: string, a: number, b: number, y0: number, y1: number): void => board(key, mix(b), mix(a), y0, y1, back)
      if (middle > 18) {
        // Grilles that lean out, with framed pictures over them.
        quad(frame, lift(mix(0.15, 0.5), 1.5), lift(mix(0.85, 0.5), 1.5), lift(mix(0.85), 2.6), lift(mix(0.15), 2.6), [back[0], 0.3, back[1]], PAINT.soot)
        pane(mix(0.15, 0.48), mix(0.85, 0.48), 1.15, 1.5, back)
        quad(frame, lift(mix(0.15, 0.5), 1.15), lift(mix(0.85, 0.5), 1.15), lift(mix(0.85), 1), lift(mix(0.15), 1), [0, -1, 0], PAINT.black)
        for (const t of [0.2, 0.6]) sheet('poster', t, t + 0.24, 3.1, 4.1)
      } else if (middle > -46 && middle < -27) {
        // Bar: windows under a red awning.
        for (const t of [0.1, 0.55]) pane(mix(t), mix(t + 0.35), 0.8, 2.2, back)
        quad(frame, lift(mix(0), 2.75), lift(mix(1), 2.75), lift(mix(1, 1.3), 2.35), lift(mix(0, 1.3), 2.35), [0, 1, 0], PAINT.bright)
        quad(frame, lift(mix(0), 2.7), lift(mix(1), 2.7), lift(mix(1, 1.3), 2.3), lift(mix(0, 1.3), 2.3), [0, -1, 0], PAINT.deep)
        wall(mix(0, 1.3), mix(1, 1.3), 2.12, 2.35, back, PAINT.red)
      } else {
        for (const t of [0.08, 0.38, 0.68]) pane(mix(t), mix(t + 0.25), 1.1, 2.5, back)
        sheet('poster', 0.1, 0.9, 2.8, 4.7)
      }
    }
    // The parapet opens where the stairs arrive.
    const [g0, g1] = [5.9, door ? top : top + 0.75]
    quad(frame, at(u0, 0.92, 5.1), at(u1, 0.92, 5.1), at(u1, 1, g0), at(u0, 1, g0), [0, -1, 0], PAINT.red)
    wall(o0, o1, g0, g1, back, PAINT.red, true)
    beam(at(u0, 0.92, 5), at(u0, 1, g0 - 0.05), 0.25, 0.35, PAINT.red)
    quad(frame, at(u0, ring.depth, top), at(u1, ring.depth, top), at(u1, 1, top), at(u0, 1, top), [0, 1, 0], PAINT.concrete)
    const [s0, s1] = [plan.at(u0, 0.985), plan.at(u1, 0.985)]
    if (!door) {
      wall(s0, s1, g1, g1 + 0.35, back, PAINT.white, true)
      pane(s0, s1, g1 + 0.35, g1 + 1.35, back, true)
      wall(s0, s1, g1 + 1.35, g1 + 1.75, back, PAINT.white)
      for (const t of [0, 0.33, 0.66]) {
        const x: P2 = [s0[0] + (s1[0] - s0[0]) * t + back[0] * 0.03, s0[1] + (s1[1] - s0[1]) * t + back[1] * 0.03]
        rail([x[0], g1 + 0.35, x[1]], [x[0], g1 + 1.35, x[1]], 0.09, PAINT.white)
      }
      if (k % 2) {
        const x: P2 = [(s0[0] + s1[0]) / 2 + back[0] * 0.25, (s0[1] + s1[1]) / 2 + back[1] * 0.25]
        box(x[0] - 0.18, x[0] + 0.18, g1 + 0.15, g1 + 0.75, x[1] - 0.45, x[1] + 0.45, PAINT.white)
      }
    }
    // The thin white roof of the boxes carries on from the visor.
    quad(frame, at(u0, 0.9, 9.72), at(u1, 0.9, 9.72), at(u1, 1.025, 9.5), at(u0, 1.025, 9.5), [0, 1, 0], PAINT.white)
    quad(frame, at(u0, 0.9, 9.6), at(u1, 0.9, 9.6), at(u1, 1.025, 9.38), at(u0, 1.025, 9.38), [0, -1, 0], PAINT.white)
  }
  // The restaurant's sign hangs in front of the columns.
  box(-73.5, -73.05, 3.1, 4.6, -43, -30, PAINT.black)
  board('bar', [-73.52, -30], [-73.52, -43], 3.1, 4.6, [-1, 0])
  board('fascia', [-55.18, -47], [-55.18, 47], roof(0) - 0.28, roof(0) + 0.53, [1, 0])

  // The shield hung in the middle of the fascia is a light box of its own: see BADGE.
  box(BADGE.e - 0.23, BADGE.e - 0.16, BADGE.y - 0.55, BADGE.y + 0.75, -0.5, 0.5, PAINT.soot)

  // Two red stairs with white steps, each up to a glazed booth.
  for (const [n, s] of [[landings[0]!, 1], [landings[1]!, -1]] as const) {
    const [e0, e1] = [-77, -74.8]
    const [low, high] = [n + s * 13, n + s * 2]
    const pts = ([[e0, 0, low], [e1, 0, low], [e1, top, high], [e0, 0, low], [e1, top, high], [e0, top, high]] as P3[]).flatMap((p) => [...toWorld(...p)])
    solid.push(...pts)
    for (let k = 0; k < 30; k++) {
      const [a, b] = [low + ((high - low) * k) / 30, low + ((high - low) * (k + 1)) / 30]
      const y = (top * (k + 1)) / 30
      quad(frame, [e0, y, a], [e1, y, a], [e1, y, b], [e0, y, b], [0, 1, 0], PAINT.white)
      quad(frame, [e0, y - top / 30, a], [e1, y - top / 30, a], [e1, y, a], [e0, y, a], [0, 0, s], PAINT.white)
    }
    quad(frame, [e0, -0.3, low], [e1, -0.3, low], [e1, top - 0.3, high], [e0, top - 0.3, high], [0, -1, 0], PAINT.red)
    for (const [e, o] of [[e0, -1], [e1, 1]] as const) {
      for (const x of [o, -o]) quad(frame, [e, -0.3, low], [e, top - 0.3, high], [e, top + 0.15, high], [e, 0.15, low], [x, 0, 0], PAINT.red)
      for (const h of [0.6, 1.05]) beam([e, h, low], [e, top + h, high], 0.06, 0.06, PAINT.black)
      for (let k = 0; k <= 8; k++) rail([e, (top * k) / 8, low + ((high - low) * k) / 8], [e, (top * k) / 8 + 1.05, low + ((high - low) * k) / 8], 0.05, PAINT.black)
    }
    // Landing and booth.
    const [n0, n1] = [Math.min(n - s * 2.4, high), Math.max(n - s * 2.4, high)]
    box(e0, -72.9, top - 0.35, top, n0, n1, PAINT.red)
    solid.push(...([[e0, top, n0], [-68, top, n0], [-68, top, n1], [e0, top, n0], [-68, top, n1], [e0, top, n1]] as P3[]).flatMap((p) => [...toWorld(...p)]))
    railing([e0, top, n0], [e0, top, n1], 1.05, PAINT.black)
    const far = s > 0 ? n0 : n1
    railing([e0, top, far], [-74.4, top, far], 1.05, PAINT.black)
    for (const x of [n0, n1]) beam([e0 + 0.1, top, x], [e0 + 0.1, top + 2.6, x], 0.14, 0.14, PAINT.white)
    box(e0 - 0.4, -73.6, top + 2.6, top + 2.75, n0 - 0.4, n1 + 0.4, PAINT.white)
    pane([e0 + 0.05, n0], [e0 + 0.05, n1], top + 1.05, top + 2.6, [-1, 0])
  }

  // The club's name over the visor, on short posts: read from the pitch and from the street.
  const name = -69.6
  for (let n = -16.5; n <= 16.6; n += 4.7) beam([name, 9.9, n], [name, 11.4, n], 0.25, 0.25, PAINT.red)
  beam([name, 11, -17.2], [name, 11, 17.2], 0.2, 0.2, PAINT.red)
  board('roof', [name + 0.08, -17.2], [name + 0.08, 17.2], 11.1, 12.45, [1, 0])
  board('roof', [name - 0.08, 17.2], [name - 0.08, -17.2], 11.1, 12.45, [-1, 0])
  box(name - 0.3, name + 0.3, 12.45, 12.75, -5.4, 5.4, PAINT.red)
  // Television platforms and the red cabin on the edge of the visor.
  box(-58.2, -55.5, 11.95, 13.3, -1.6, 1.8, PAINT.bright)
  for (const n of [-33, 28]) box(-57.8, -55.4, 11.95, 12.05, n - 1.6, n + 1.6, PAINT.soot)
}

/** Twenty-two glazed boxes with their own seats right on the pitch. */
function boxes(kit: ColosoKit): void {
  const { frame, quad, beam, box, wall, rail, pane, solid, toWorld } = kit
  const [e0, e1] = BOXES.e
  const [n0, n1] = BOXES.n
  const glazed = -47.4
  const unit = (n1 - n0) / BOXES.count
  // Grey wall along the touchline and three steps of red seats behind it.
  box(e1 - 0.28, e1, 0, 0.95, n0, n1, '#6d7076', true)
  for (let r = 0; r < 3; r++) {
    const [a, b, y] = [e1 - 0.3 - r * 1.25, e1 - 0.3 - (r + 1) * 1.25, 0.25 + r * 0.22]
    quad(frame, [a, y, n0], [a, y, n1], [b, y, n1], [b, y, n0], [0, 1, 0], PAINT.precast)
    wall([a, n0], [a, n1], y - 0.25, y, [1, 0], PAINT.concrete)
  }
  solid.push(...([[e1 - 0.3, 0.2, n0], [e1 - 0.3, 0.2, n1], [glazed, 0.75, n1], [e1 - 0.3, 0.2, n0], [glazed, 0.75, n1], [glazed, 0.75, n0]] as P3[]).flatMap((p) => [...toWorld(...p)]))
  for (let k = 0; k <= BOXES.count; k++) {
    const n = n0 + unit * k
    beam([glazed, 0.6, n], [glazed, 2.3, n], 0.14, 0.14, PAINT.black)
    if (k === BOXES.count) continue
    pane([glazed, n + 0.06], [glazed, n + unit - 0.06], 0.95, 2.25, [1, 0], true)
    rail([glazed + 0.02, 0.95, n], [glazed + 0.02, 0.95, n + unit], 0.07, PAINT.black)
    // Dividing screens between the terraces.
    if (k) box(glazed, glazed + 1.2, 0.7, 1.7, n - 0.03, n + 0.03, PAINT.black)
  }
  wall([glazed, n0], [glazed, n1], 0.6, 0.95, [1, 0], PAINT.soot, true)
  // Flat dark roof with a bronze edge.
  box(glazed - 0.1, glazed + 0.9, 2.25, 2.72, n0 - 0.2, n1 + 0.2, PAINT.bronze)
  box(e0, glazed, 2.4, 2.66, n0 - 0.2, n1 + 0.2, PAINT.soot, true)
  wall([e0, n0], [e0, n1], 0, 2.4, [-1, 0], PAINT.black, true)
  for (const [n, s] of [[n0, -1], [n1, 1]] as const) {
    wall([e0, n], [glazed, n], 0, 2.4, [0, s], PAINT.black, true)
    wall([glazed, n], [e1, n], 0, 0.95, [0, s], '#6d7076', true)
  }
}

/** What stands between the pitch and the terraces: fences, moat, benches. */
function pitchside(kit: ColosoKit): void {
  const { frame, bowl, quad, beam, box, wall, rail, bars, wire, slab } = kit
  // Steel grille behind both goals and round the corners, on a low red wall, with bent tops.
  const grille = (pts: readonly P2[]): void => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      const count = Math.max(1, Math.round(l / 2.9))
      const inward: P2 = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) ? [-Math.sign(a[0]), 0] : [0, -Math.sign(a[1])]
      for (let k = 0; k < count; k++) {
        const p = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        const [c, d] = [p(k / count), p((k + 1) / count)]
        for (const s of [1, -1]) wall([c[0] + inward[0] * 0.08 * s, c[1] + inward[1] * 0.08 * s], [d[0] + inward[0] * 0.08 * s, d[1] + inward[1] * 0.08 * s], 0, 0.62, [inward[0] * s, inward[1] * s], PAINT.red, s > 0)
        slab([[c[0] + inward[0] * 0.08, c[1] + inward[1] * 0.08], [d[0] + inward[0] * 0.08, d[1] + inward[1] * 0.08], [d[0] - inward[0] * 0.08, d[1] - inward[1] * 0.08], [c[0] - inward[0] * 0.08, c[1] - inward[1] * 0.08]], 0.62, true, PAINT.bright)
        wire(bars, [c[0], 0.62, c[1]], [d[0], 0.62, d[1]], 2.3)
        rail([c[0], 0.6, c[1]], [c[0], 3, c[1]], 0.09, PAINT.steel)
        beam([c[0], 3, c[1]], [c[0] + inward[0] * 0.45, 3.4, c[1] + inward[1] * 0.45], 0.06, 0.06, PAINT.steel)
        for (const y of [0.33, 1]) rail([c[0] + inward[0] * 0.45 * y, 3 + 0.4 * y, c[1] + inward[1] * 0.45 * y], [d[0] + inward[0] * 0.45 * y, 3 + 0.4 * y, d[1] + inward[1] * 0.45 * y], 0.025, PAINT.steel)
      }
    }
  }
  // The gaps are the gates that lead to the corner doors.
  grille([[-43, 53.6], [-40.8, 54.4]])
  grille([[-38.4, 55.3], [-36.5, 55.7], [36.2, 55.6], [39.6, 54.1]])
  grille([[41.9, 53], [42.4, 50]])
  grille([[41.4, -52.8], [41.2, -54.4]])
  grille([[38.6, -55.9], [-38.4, -55.9]])
  grille([[-41, -55.9], [-43, -55.6]])
  // Painted wall behind the south goal, read from the pitch.
  {
    const s = STRIPS.get('front')!
    for (const n of [-55.8, 55.52]) {
      const f = n < 0 ? 1 : -1
      quad(bowl, [34 * f, 0.02, n], [-34 * f, 0.02, n], [-34 * f, 0.6, n], [34 * f, 0.6, n], [0, 0, f], '#ffffff', [0, v(s.y + s.h - 1), 1, v(s.y + 1)])
    }
  }

  // East side: a red wall with boards, the narrow moat, red steps and the walkway in front of the seats.
  const [n0, n1] = [-46.6, 46.3]
  box(42.45, 42.75, 0, 1, n0, n1, PAINT.red, true)
  for (let n = n0 + 1; n < n1 - 5; n += 6.2) wall([42.44, n], [42.44, n + 5.6], 0.12, 0.88, [-1, 0], PAINT.black)
  slab([[42.75, n0], [44.7, n0], [44.7, n1], [42.75, n1]], 0.06, true, '#24382c')
  wall([44.7, n0], [44.7, n1], 0, 0.7, [-1, 0], PAINT.concrete, true)
  for (let r = 0; r < 4; r++) {
    const [a, b, y] = [44.7 + r * 0.85, 44.7 + (r + 1) * 0.85, 0.7 + r * 0.24]
    slab([[a, n0], [b, n0], [b, n1], [a, n1]], y, true, PAINT.red, true)
    if (r) wall([a, n0], [a, n1], y - 0.24, y, [-1, 0], PAINT.deep, true)
  }
  slab([[48.1, n0], [50.3, n0], [50.3, n1], [48.1, n1]], 1.55, true, PAINT.precast, true)
  wall([48.1, n0], [48.1, n1], 1.42, 1.55, [-1, 0], PAINT.concrete)
  for (let n = n0; n < n1 - 1; n += 3.1) {
    rail([44.75, 0.7, n], [44.75, 1.7, n], 0.06, PAINT.black)
    rail([44.75, 1.7, n], [44.75, 1.7, Math.min(n1, n + 3.1)], 0.06, PAINT.black)
  }
  for (const [n, s] of [[n0, -1], [n1, 1]] as const) for (const o of [s, -s]) quad(frame, [42.75, 0, n], [50.4, 0, n], [50.4, 2.5, n], [42.75, 1, n], [0, 0, o], PAINT.red, undefined, o === s)

  // Players' tunnel under the seats, and two dark angular benches.
  box(50.05, 50.3, 1.55, 4.1, -3.2, 0.4, PAINT.black)
  wall([50.02, -2.9], [50.02, 0.1], 1.6, 3.8, [-1, 0], '#07080a')
  for (const [a, b] of [[-18.8, -11.4], [7.2, 14.6]] as const) {
    box(42.2, 42.4, 0, 1.75, a, b, PAINT.soot, true)
    quad(frame, [42.4, 1.95, a], [42.4, 1.95, b], [40.6, 2.15, b], [40.6, 2.15, a], [0, 1, 0], PAINT.black)
    quad(frame, [42.4, 1.88, a], [42.4, 1.88, b], [40.6, 2.08, b], [40.6, 2.08, a], [0, -1, 0], PAINT.soot)
    wall([40.6, a], [40.6, b], 2.0, 2.16, [-1, 0], PAINT.red)
    for (const n of [a, b]) for (const o of [1, -1]) quad(frame, [42.4, 0, n], [41.5, 0, n], [40.7, 2.08, n], [42.4, 1.9, n], [0, 0, o], PAINT.black)
    for (let n = a + 0.45; n < b - 0.2; n += 0.62) {
      box(41.65, 42.15, 0.35, 0.47, n - 0.24, n + 0.24, PAINT.red)
      box(42.05, 42.18, 0.47, 1.25, n - 0.24, n + 0.24, PAINT.red)
    }
  }
}

// ---- Seats ----------------------------------------------------------------------------------------------------------

const SEAT_PITCH = 0.5
/** Colour of every seat of a side stand, row by row from the front; null on the aisles. */
export function seatColors(ring: Ring): (string | null)[][] {
  const plan = planOf(ring.stations)
  const across = Math.round(plan.length / SEAT_PITCH)
  const bays = Math.round(plan.length / 13)
  return Array.from({ length: ring.rows[1] - ring.rows[0] }, (_, r) =>
    Array.from({ length: across }, (_, c) => {
      const t = ((c + 0.5) / across) * bays
      if (Math.abs(t - Math.round(t)) * (plan.length / bays) < 0.62) return null
      if (ring.key === 'este' && r < 2) return null
      // Mostly black in front and red behind, with the mixed seats the east stand shows on photographs.
      const mixed = ring.key === 'este' && Math.abs(r - ring.redFrom) < 4 && (c * 7919 + r * 104729) % 5 === 0
      return (r >= ring.redFrom) !== mixed ? PAINT.red : '#24262b'
    }),
  )
}
export function seatSpots(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>): SeatSpot[] {
  const { toWorld, heading } = stadiumFrame(info)
  const out: SeatSpot[] = []
  const put = (e: number, y: number, n: number, yaw: number, color: string): void => {
    const [x, h, z] = toWorld(e, y, n)
    out.push({ x, y: h, z, yaw, color })
  }
  for (const ring of RINGS) {
    if (!ring.seats) continue
    const plan = planOf(ring.stations)
    const grid = seatColors(ring)
    grid[0]!.forEach((_, c) => {
      const u = (c + 0.5) / grid[0]!.length
      const [a, b] = [plan.at(u, 0), plan.at(u, 1)]
      const yaw = heading(a[0] - b[0], a[1] - b[1])
      grid.forEach((row, r) => {
        const color = row[c]
        if (!color) return
        const [e, n] = plan.at(u, (ring.depth * (r + 0.72)) / grid.length)
        put(e, ring.y0 + ring.rise * r, n, yaw, color)
      })
    })
  }
  const [n0, n1] = BOXES.n
  for (let r = 0; r < 3; r++) for (let n = n0 + 0.6; n < n1 - 0.3; n += 0.56) if ((n - n0) % ((n1 - n0) / BOXES.count) > 0.6) put(BOXES.e[1] - 1.1 - r * 1.25, 0.25 + r * 0.22, n, heading(1, 0), PAINT.red)
  return out
}
