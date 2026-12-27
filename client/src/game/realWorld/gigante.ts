import { curve, makeKit, stadiumFrame, type MeshBuffers, type P2, type P3, type Part, type SeatSpot } from './stadiumKit'
import type { StadiumInfo } from './types'

/**
 * Gigante de Arroyito as it stands in December 2026, with the third tier of the river stand opened on 7 November 2026.
 * The plan of the four stands is the OpenStreetMap survey; heights and row counts are measured from photographs
 * (about ±10%). Sources, measurements and what is interpreted: docs/GIGANTE.md. Pure: no renderer, no DOM.
 *
 * Ground frame: e = metres towards the river (east), n = metres towards the Regatas club (north), y = up; origin at the
 * centre of the pitch. Every stand runs from left to right as seen from the pitch, so its lettering reads correctly.
 */
export const GIGANTE_ID = 'w73878564'
/** Its pitch in OpenStreetMap; the chunk pipeline appends the chunk to the id. */
export const GIGANTE_PITCH = 'w257640754@'

export type Side = 'regatas' | 'genova' | 'rio' | 'cordiviola'

export const PAINT = {
  blue: '#1f4fa8', deep: '#173a86', seat: '#2b3fb0', royal: '#1f62d8', sky: '#3f86c4', yellow: '#f2c21c', cream: '#e9d67a',
  concrete: '#b9b8b2', precast: '#b7b6b0', white: '#eceeee', steel: '#dfe5e8', dark: '#20262e', glass: '#31424e',
} as const

export interface Vomitory {
  /** Position along the stand, 0..1. */
  readonly u: number
}
export interface Tier {
  readonly name: string
  /** Front and back, as a share of the stand's depth. */
  readonly d: readonly [number, number]
  readonly y: readonly [number, number]
  readonly rows: number
  /** Seats, or bare terrace with crush barriers. */
  readonly kind: 'seats' | 'terrace'
  readonly color: string
  readonly vomitories?: readonly Vomitory[]
  /** Rows taken by a vomitory: first and one past the last. */
  readonly mouth?: readonly [number, number]
}
/** Letters made out of seats: rows from the front, extent along the stand. */
export interface SeatText {
  readonly tier: string
  readonly text: string
  readonly u: readonly [number, number]
  readonly rows: readonly [number, number]
  readonly ink: string
  /** Seats around the letters, if not the tier's own colour. */
  readonly field?: { readonly color: string; readonly u: readonly [number, number]; readonly rows: readonly [number, number] }
}
export interface Stand {
  readonly side: Side
  /** Name painted by nobody, used by everybody. */
  readonly name: string
  readonly inner: readonly P2[]
  readonly outer: readonly P2[]
  readonly tiers: readonly Tier[]
  readonly texts: readonly SeatText[]
  /** Letters on the inside of the top parapet, blue on yellow. */
  readonly crown?: { readonly text: string; readonly u: readonly [number, number] }
}

/** The real stands carry the club's name; the game's clubs are fictional (docs/GAME_DESIGN.md). */
export const CLUB_LETTERS = 'LOS GUERREROS'

const even = (n: number, a = 0.1, b = 0.9): Vomitory[] => Array.from({ length: n }, (_, i) => ({ u: a + ((b - a) * i) / (n - 1) }))

export const STANDS: readonly Stand[] = [
  {
    side: 'regatas', name: 'Popular Regatas',
    inner: [[-38.4, 50.8], [-34.2, 52.4], [-21.1, 54.3], [-5.6, 55.6], [10.6, 55.4], [26.1, 54.4], [37.4, 52.8], [41.3, 51]],
    outer: [[-43.1, 75.5], [-23.7, 79.4], [-4.2, 81], [19.8, 81], [38.8, 78.9], [50.1, 76.7]],
    tiers: [
      { name: 'low', d: [0, 0.52], y: [1.1, 7.1], rows: 15, kind: 'terrace', color: PAINT.sky },
      { name: 'high', d: [0.44, 1], y: [8.7, 18.2], rows: 19, kind: 'terrace', color: PAINT.sky, vomitories: even(5), mouth: [3, 8] },
    ],
    texts: [],
    crown: { text: 'GIGANTE DE ARROYITO', u: [0.2, 0.8] },
  },
  {
    side: 'genova', name: 'Popular Génova',
    inner: [[40.5, -53.6], [36, -54.4], [22.4, -56.2], [5.9, -57.2], [-12, -56.8], [-25.8, -55.4], [-37.5, -53.2]],
    outer: [[48.9, -82.2], [30.6, -85.7], [12.6, -86.9], [-6.1, -86.9], [-24.2, -85.1], [-42.8, -80.9]],
    tiers: [
      { name: 'low', d: [0, 0.52], y: [1.1, 7.5], rows: 17, kind: 'terrace', color: PAINT.sky },
      { name: 'high', d: [0.44, 1], y: [8.9, 18.9], rows: 21, kind: 'terrace', color: PAINT.sky, vomitories: even(5), mouth: [3, 8] },
    ],
    texts: [],
    crown: { text: 'CLUB ATLETICO ' + CLUB_LETTERS, u: [0.06, 0.94] },
  },
  {
    side: 'cordiviola', name: 'Platea Cordiviola',
    inner: [[-35.6, -53.4], [-38, -50.8], [-38.4, -40], [-38.4, 0], [-38.2, 42], [-37.6, 47], [-35.6, 49.6]],
    outer: [[-52.8, -73.2], [-59.4, -67.7], [-63.7, -59.8], [-66.2, -49.4], [-66.2, 0], [-66.1, 44.6], [-65.2, 51.1], [-62.1, 57.2], [-58.1, 63.1], [-52, 68.3]],
    tiers: [
      { name: 'low', d: [0, 0.54], y: [1.0, 8.4], rows: 19, kind: 'seats', color: PAINT.seat },
      { name: 'high', d: [0.47, 1], y: [10, 20], rows: 19, kind: 'seats', color: PAINT.blue, vomitories: [{ u: 0.08 }, { u: 0.21 }, { u: 0.36 }, { u: 0.64 }, { u: 0.79 }, { u: 0.92 }], mouth: [3, 8] },
    ],
    texts: [
      { tier: 'low', text: CLUB_LETTERS, u: [0.16, 0.84], rows: [7, 17], ink: PAINT.deep, field: { color: PAINT.yellow, u: [0.13, 0.87], rows: [5, 19] } },
      { tier: 'high', text: '1889', u: [0.245, 0.325], rows: [4, 12], ink: PAINT.yellow },
      { tier: 'high', text: '2026', u: [0.675, 0.755], rows: [4, 12], ink: PAINT.yellow },
    ],
  },
  {
    side: 'rio', name: 'Platea Río',
    inner: [[36, 50.2], [38, 48], [38.6, 43], [38.7, 0], [38.9, -46], [38.2, -51.4], [36.2, -53.8]],
    outer: [[61.2, 71.7], [66.7, 66.4], [75.9, 56.1], [79.6, 46.8], [80.5, 27.1], [81.1, 7.5], [82.2, -19], [82.8, -38.4], [81.5, -58.1], [75.7, -72.2], [64.4, -80.6]],
    tiers: [
      { name: 'low', d: [0, 0.44], y: [0.9, 8.6], rows: 22, kind: 'seats', color: PAINT.seat },
      { name: 'high', d: [0.4, 1], y: [9.8, 20.2], rows: 30, kind: 'seats', color: PAINT.blue, vomitories: even(8, 0.09, 0.91), mouth: [3, 8] },
    ],
    texts: [{ tier: 'high', text: 'GIGANTE DE ARROYITO', u: [0.223, 0.777], rows: [12, 25], ink: PAINT.yellow }],
  },
]

/** The 2026 tier: 116 m long and 16 m deep on 23 precast frames, six levels, three stair towers. */
export const THIRD: Stand = {
  side: 'rio', name: 'Tercera bandeja',
  inner: [[78.8, 58], [81.6, -58]],
  outer: [[94.8, 58.4], [97.6, -57.6]],
  tiers: [{ name: 'third', d: [0, 1], y: [23.4, 34.6], rows: 18, kind: 'seats', color: PAINT.royal, vomitories: even(6, 0.115, 0.885), mouth: [2, 7] }],
  texts: [],
}
export const FRAMES = 23
const LEVELS = 6
const FLIGHTS = 12
/** Floor of the vomitories of the third tier, reached by the stairs. */
export const THIRD_FLOOR = 23.4 + 11.2 / 18

/** Letters of the supporters' long banner under the third tier. */
export const BANNER = 'EL PUEBLO ES GUERRERO'

export const TOWERS: readonly P2[] = [[-65, -80.5], [-60.5, 79.5], [69.5, -92.5], [74.5, 81.5]]
export const TOWER_HEIGHT = 48

// ---------------------------------------------------------------------------------------------------------------------

export interface Plan {
  readonly at: (u: number, d: number) => P2
  readonly length: number
}
export function planOf(stand: Stand): Plan {
  const [inner, outer] = [curve(stand.inner), curve(stand.outer)]
  const middle = (inner.length + outer.length) / 2
  return {
    length: middle,
    at(u, d) {
      const [a, b] = [inner.at(u), outer.at(u)]
      return [a[0] + (b[0] - a[0]) * d, a[1] + (b[1] - a[1]) * d]
    },
  }
}

const MOUTH_WIDTH = 2.8
/** Breaks along a tier: a regular grid plus both edges of every vomitory. */
export function columns(plan: Plan, tier: Tier): { u: number; open: boolean }[] {
  const half = MOUTH_WIDTH / 2 / plan.length
  const edges = (tier.vomitories ?? []).flatMap((v) => [v.u - half, v.u + half])
  const count = Math.round(plan.length / 3)
  const grid = Array.from({ length: count + 1 }, (_, i) => i / count).filter((u) => !edges.some((e) => Math.abs(e - u) < 0.4 / plan.length))
  const inside = (u: number): boolean => (tier.vomitories ?? []).some((v) => Math.abs(u - v.u) < half - 1e-6)
  const us = [...grid.filter((u) => !inside(u)), ...edges].sort((a, b) => a - b)
  return us.map((u, i) => ({ u, open: inside((u + (us[i + 1] ?? u)) / 2) }))
}

export interface Strip {
  /** Top row and height in the atlas, pixels. */
  readonly y: number
  readonly h: number
}
export interface GiganteModel {
  /** Seating bowl, textured from the atlas. */
  readonly bowl: MeshBuffers
  /** Everything built: frames, slabs, walls, soffits; vertex colours. */
  readonly frame: MeshBuffers
  readonly collider: { readonly vertices: Float32Array; readonly indices: Uint32Array }
  readonly rails: readonly Part[]
  readonly lamps: readonly Part[]
  readonly toWorld: (e: number, y: number, n: number) => P3
  /** Heading of a plane whose front looks along (e, n). */
  readonly heading: (e: number, n: number) => number
}

export const ATLAS = { width: 2048, height: 2112, row: 10, crown: 36, wall: 20, banner: 44 } as const
export const stripKey = (s: Stand, part: string): string => `${s.name}/${part}`
/** Where each tier, crown and wall lives in the texture atlas. */
export const STRIPS: ReadonlyMap<string, Strip> = (() => {
  const out = new Map<string, Strip>()
  let y = 4
  const put = (key: string, h: number): void => {
    out.set(key, { y, h })
    y += h + 6
  }
  for (const s of [...STANDS, THIRD]) {
    for (const t of s.tiers) put(stripKey(s, t.name), t.rows * ATLAS.row)
    if (s.crown) put(stripKey(s, 'crown'), ATLAS.crown)
    if (s !== THIRD) put(stripKey(s, 'wall'), ATLAS.wall)
  }
  put('banner', ATLAS.banner)
  return out
})()

const SEAT_PITCH = 0.5
export const seatsAlong = (length: number): number => Math.round(length / SEAT_PITCH)

/** Aisles: a stair every so many seats, and one on each side of a vomitory. */
export function isAisle(plan: Plan, tier: Tier, u: number): boolean {
  const near = (tier.vomitories ?? []).find((v) => Math.abs(u - v.u) * plan.length < MOUTH_WIDTH / 2 + 0.62)
  if (near) return true
  if (tier.vomitories) return u * plan.length < 0.8 || (1 - u) * plan.length < 0.8
  const bays = Math.round(plan.length / 13)
  const t = u * bays
  return Math.abs(t - Math.round(t)) * (plan.length / bays) < 0.55
}

export function buildGigante(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>): GiganteModel {
  const { toWorld, heading, bowl, frame, solid, rails, lamps, quad, beam, box, wall, rail, railing, collider } = makeKit(info)

  const v = (y: number): number => 1 - y / ATLAS.height
  const UP: P3 = [0, 1, 0]
  const DOWN: P3 = [0, -1, 0]

  for (const stand of [...STANDS, THIRD]) {
    const third = stand === THIRD
    const plan = planOf(stand)
    const at = (u: number, d: number, y: number): P3 => {
      const [e, n] = plan.at(u, d)
      return [e, y, n]
    }
    const outward = (u: number): P2 => {
      const [a, b] = [plan.at(u, 0), plan.at(u, 1)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    }
    const depth = Math.hypot(plan.at(0.5, 1)[0] - plan.at(0.5, 0)[0], plan.at(0.5, 1)[1] - plan.at(0.5, 0)[1])

    for (const tier of stand.tiers) {
      const strip = STRIPS.get(stripKey(stand, tier.name))!
      const cols = columns(plan, tier)
      const [d0, d1] = tier.d
      const rise = (tier.y[1] - tier.y[0]) / tier.rows
      const dAt = (r: number): number => d0 + ((d1 - d0) * r) / tier.rows
      const yAt = (r: number): number => tier.y[0] + rise * r
      const [m0, m1] = tier.mouth ?? [0, 0]
      const raised = tier.name !== 'low'
      cols.slice(0, -1).forEach(({ u: u0, open }, i) => {
        const u1 = cols[i + 1]!.u
        const back = outward((u0 + u1) / 2)
        const front: P3 = [-back[0], 0, -back[1]]
        for (let r = 0; r < tier.rows; r++) {
          if (open && r >= m0 && r < m1) continue
          // Row r: a riser up from the row in front, then the tread the seat stands on. Texture rows grow upwards.
          const top = strip.y + strip.h - (r + 1) * ATLAS.row
          const [vRise0, vRise1, vTread1] = [v(top + ATLAS.row - 0.6), v(top + ATLAS.row * 0.55), v(top + 0.6)]
          const y = yAt(r)
          if (r > 0) quad(bowl, at(u0, dAt(r), y - rise), at(u1, dAt(r), y - rise), at(u1, dAt(r), y), at(u0, dAt(r), y), front, '#ffffff', [u0, vRise0, u1, vRise1])
          quad(bowl, at(u0, dAt(r), y), at(u1, dAt(r), y), at(u1, dAt(r + 1), y), at(u0, dAt(r + 1), y), UP, '#ffffff', [u0, vRise1, u1, vTread1])
        }
        // Walkable slope through the treads: the rows are steeper than the player's step.
        const slope = (from: number, to: number): void => {
          const pts = [at(u0, dAt(from), yAt(from)), at(u1, dAt(from), yAt(from)), at(u1, dAt(to), yAt(to - 1)), at(u0, dAt(to), yAt(to - 1))].map((p) => toWorld(...p))
          solid.push(...pts[0]!, ...pts[1]!, ...pts[2]!, ...pts[0]!, ...pts[2]!, ...pts[3]!)
        }
        if (open) {
          slope(0, m0)
          slope(m1, tier.rows)
        } else slope(0, tier.rows)

        if (open) {
          const floor = yAt(m0 - 1)
          const concrete = third ? PAINT.white : PAINT.cream
          quad(frame, at(u0, dAt(m0), floor), at(u1, dAt(m0), floor), at(u1, dAt(m1), floor), at(u0, dAt(m1), floor), UP, PAINT.concrete, undefined, true)
          const below = floor - 0.3
          quad(frame, at(u0, dAt(m0 - (m0 % 2)), below), at(u1, dAt(m0 - (m0 % 2)), below), at(u1, dAt(m1) + 0.6 / depth, below), at(u0, dAt(m1) + 0.6 / depth, below), DOWN, third ? PAINT.concrete : PAINT.yellow)
          if (!third) {
            // The passage seen from the street: a yellow box hanging from the soffit.
            const [e, f] = [plan.at(u0, dAt(m1) + 0.6 / depth), plan.at(u1, dAt(m1) + 0.6 / depth)]
            wall(e, f, below, yAt(m1) + 0.2, back, PAINT.yellow)
          }
          for (const [u, s] of [[u0, 1], [u1, -1]] as const) {
            const side: P3 = [(plan.at(u1, 0.5)[0] - plan.at(u0, 0.5)[0]) * s, 0, (plan.at(u1, 0.5)[1] - plan.at(u0, 0.5)[1]) * s]
            const lip = 0.9
            for (const out of [side, [-side[0], 0, -side[2]] as P3])
              quad(frame, at(u, dAt(m0), floor), at(u, dAt(m1), floor), at(u, dAt(m1), yAt(m1) + lip), at(u, dAt(m0), yAt(m0) + lip), out, concrete, undefined, out === side)
          }
          // Lintel; the third tier is open to its gallery, the old ones lead into the dark.
          const [a, b] = [plan.at(u0, dAt(m1)), plan.at(u1, dAt(m1))]
          if (third) wall(a, b, floor + 2.3, yAt(m1) + 0.9, [front[0], front[2]], concrete, true)
          else {
            wall(a, b, floor, floor + 2.1, [front[0], front[2]], '#11151b', true)
            wall(a, b, floor + 2.1, yAt(m1) + 0.9, [front[0], front[2]], concrete, true)
          }
          wall(a, b, yAt(m1) - 0.1, yAt(m1) + 0.9, back, concrete)
          railing(at(u0, dAt(m1), yAt(m1) + 0.9), at(u1, dAt(m1), yAt(m1) + 0.9), 0.35)
        }

        // Front edge.
        if (raised) {
          const [a, b] = [plan.at(u0, d0 - 0.18 / depth), plan.at(u1, d0 - 0.18 / depth)]
          const low = tier.y[0] - (third ? 1.5 : 0.95)
          const lip = tier.y[0] + 0.45
          const face = third ? PAINT.precast : PAINT.yellow
          wall(a, b, low, lip, [front[0], front[2]], face, true)
          const [c, d] = [plan.at(u0, d0), plan.at(u1, d0)]
          wall(c, d, tier.y[0], lip, back, face)
          quad(frame, [a[0], lip, a[1]], [b[0], lip, b[1]], [d[0], lip, d[1]], [c[0], lip, c[1]], UP, face)
          railing([a[0], lip, a[1]], [b[0], lip, b[1]], 0.65, third ? PAINT.steel : PAINT.cream)
        } else {
          const wallStrip = STRIPS.get(stripKey(stand, 'wall'))!
          const [a, b] = [plan.at(u0, -0.012), plan.at(u1, -0.012)]
          quad(bowl, [a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], tier.y[0] + 0.12, b[1]], [a[0], tier.y[0] + 0.12, a[1]], front, '#ffffff', [u0, v(wallStrip.y + wallStrip.h - 0.6), u1, v(wallStrip.y + 0.6)], true)
          quad(frame, [a[0], tier.y[0] + 0.12, a[1]], [b[0], tier.y[0] + 0.12, b[1]], at(u1, 0, tier.y[0] + 0.12), at(u0, 0, tier.y[0] + 0.12), UP, PAINT.precast)
          // Behind the goals a fence stands on that wall; the seats only have a low glass and rail.
          railing([a[0], tier.y[0] + 0.12, a[1]], [b[0], tier.y[0] + 0.12, b[1]], tier.kind === 'terrace' ? 2.1 : 0.5, tier.kind === 'terrace' ? '#8fa0b0' : PAINT.steel)
          // Back of the lower tier, under the upper one.
          const [c, d] = [plan.at(u0, d1), plan.at(u1, d1)]
          const above = stand.tiers[1]!
          const roof = above.y[0] + ((above.y[1] - above.y[0]) * (d1 - above.d[0])) / (above.d[1] - above.d[0]) - 0.4
          // A hand's breadth further out than the soffit's own riser, which stands on the same line.
          wall(plan.at(u0, d1 + 0.2 / depth), plan.at(u1, d1 + 0.2 / depth), 0, roof, back, i % 5 === 2 ? PAINT.dark : PAINT.deep, true)
          wall(c, d, tier.y[1] - rise, roof, [front[0], front[2]], PAINT.dark, true)
        }

        // Stepped soffit, yellow over the street as on the real ground; bare precast under the new tier.
        if (raised) {
          const under = 0.62
          const step = 2
          for (let r = 0; r < tier.rows; r += step) {
            if (open && r + step > m0 && r < m1) continue
            const next = Math.min(tier.rows, r + step)
            const y = yAt(r) - under
            const shade = third ? PAINT.concrete : PAINT.yellow
            quad(frame, at(u0, dAt(r), y), at(u1, dAt(r), y), at(u1, dAt(next), y), at(u0, dAt(next), y), DOWN, shade)
            if (next < tier.rows) quad(frame, at(u0, dAt(next), y), at(u1, dAt(next), y), at(u1, dAt(next), yAt(next) - under), at(u0, dAt(next), yAt(next) - under), [back[0], 0, back[1]], shade)
          }
          // Top parapet: outside band, coping, and the inside that carries the crown letters.
          const [a, b, c, d] = [plan.at(u0, d1), plan.at(u1, d1), plan.at(u0, d1 + 0.22 / depth), plan.at(u1, d1 + 0.22 / depth)]
          const base = tier.y[1] - rise
          const top = tier.y[1] + 1.15
          wall(c, d, base - 1.3, top, back, third ? PAINT.white : PAINT.blue, true)
          quad(frame, [a[0], top, a[1]], [b[0], top, b[1]], [d[0], top, d[1]], [c[0], top, c[1]], UP, third ? PAINT.white : PAINT.cream)
          const crown = STRIPS.get(stripKey(stand, 'crown'))
          if (crown) quad(bowl, [a[0], base, a[1]], [b[0], base, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], front, '#ffffff', [u0, v(crown.y + crown.h - 0.6), u1, v(crown.y + 0.6)], true)
          else wall(a, b, base, top, [front[0], front[2]], third ? PAINT.white : PAINT.cream, true)
        }
      })

      // Side walls: closed under the lower tier, a deep blue edge on the upper ones, white on the new one.
      for (const u of [0, 1]) {
        const along = plan.at(1, 0.5)
        const other = plan.at(0, 0.5)
        const s = u ? 1 : -1
        const out: P3 = [(along[0] - other[0]) * s, 0, (along[1] - other[1]) * s]
        const color = third ? PAINT.white : PAINT.blue
        for (let r = 0; r < tier.rows; r++) {
          const lip = third ? 1 : 0.7
          const low = (k: number): number => (raised ? yAt(k) - 1.1 : 0)
          for (const o of [out, [-out[0], 0, -out[2]] as P3])
            quad(frame, at(u, dAt(r), low(r)), at(u, dAt(r + 1), low(r + 1)), at(u, dAt(r + 1), yAt(r + 1) + lip), at(u, dAt(r), yAt(r) + lip), o, color, undefined, o === out)
        }
      }

      // Crush barriers on the terraces, staggered row by row.
      if (tier.kind === 'terrace') {
        for (let r = 2; r < tier.rows - 1; r += 3) {
          const gap = 6.2
          const count = Math.floor(plan.length / gap)
          for (let k = 0; k < count; k++) {
            const u = (k + (((r - 2) / 3) % 2 ? 0.75 : 0.25)) / count
            const half = 1.25 / plan.length
            if ((tier.vomitories ?? []).some((q) => Math.abs(q.u - u) * plan.length < 3.4) && r < m1 + 2) continue
            const [a, b] = [at(u - half, dAt(r + 0.2), yAt(r)), at(u + half, dAt(r + 0.2), yAt(r))]
            rail([a[0], a[1] + 1.05, a[2]], [b[0], b[1] + 1.05, b[2]], 0.075, PAINT.white)
            for (const p of [a, b]) rail(p, [p[0], p[1] + 1.05, p[2]], 0.07, PAINT.white)
          }
        }
      }
    }

    // ---- What holds the old stands up: blue frames, a gallery and the street front ----
    if (!third) {
      const upper = stand.tiers[1]!
      const low = stand.tiers[0]!
      const count = Math.round(plan.length / 6)
      const soffit = (d: number): number => upper.y[0] + ((upper.y[1] - upper.y[0]) * (d - upper.d[0])) / (upper.d[1] - upper.d[0]) - 1
      const gallery = 4.3
      for (let k = 0; k <= count; k++) {
        const u = 0.004 + (0.992 * k) / count
        const foot = 0.8
        beam(at(u, foot, 0), at(u, foot, soffit(foot - 0.06)), 0.55, 0.9, PAINT.blue, true)
        // The raker leans out over the street, thinner towards the tip.
        beam(at(u, low.d[1], soffit(low.d[1]) - 0.35), at(u, foot, soffit(foot) - 0.5), 0.5, 1.2, PAINT.blue)
        beam(at(u, foot, soffit(foot) - 0.5), at(u, 0.995, soffit(0.995) - 0.1), 0.5, 0.75, PAINT.blue)
        if (k === count) continue
        const u1 = 0.004 + (0.992 * (k + 1)) / count
        const o = outward((u + u1) / 2)
        beam(at(u, foot, soffit(foot) - 1.6), at(u1, foot, soffit(foot) - 1.6), 0.35, 0.6, PAINT.blue)
        quad(frame, at(u, low.d[1], gallery), at(u1, low.d[1], gallery), at(u1, 0.92, gallery), at(u, 0.92, gallery), UP, PAINT.concrete)
        quad(frame, at(u, low.d[1], gallery - 0.35), at(u1, low.d[1], gallery - 0.35), at(u1, 0.92, gallery - 0.35), at(u, 0.92, gallery - 0.35), DOWN, PAINT.precast)
        const [a, b] = [plan.at(u, 0.92), plan.at(u1, 0.92)]
        // Ground floor: blue plinth, a band of windows or a gate, blue beam. River gates sit behind the new building.
        const gate = k % 5 === 2
        wall(a, b, gallery - 0.45, gallery + 0.15, o, PAINT.blue)
        railing([a[0], gallery + 0.15, a[1]], [b[0], gallery + 0.15, b[1]], 1, PAINT.white)
        if (gate) {
          for (let j = 0; j <= 14; j++) {
            const [e, n] = [a[0] + ((b[0] - a[0]) * j) / 14, a[1] + ((b[1] - a[1]) * j) / 14]
            rail([e, 0, n], [e, 3, n], 0.05, PAINT.yellow)
          }
          wall(a, b, 3, gallery - 0.45, o, PAINT.yellow)
          solid.push(...toWorld(a[0], 0, a[1]), ...toWorld(b[0], 0, b[1]), ...toWorld(b[0], 3, b[1]), ...toWorld(a[0], 0, a[1]), ...toWorld(b[0], 3, b[1]), ...toWorld(a[0], 3, a[1]))
        } else {
          wall(a, b, 0, 1.5, o, k % 2 ? PAINT.blue : PAINT.deep, true)
          wall(a, b, 1.5, 3.1, o, PAINT.glass, true)
          wall(a, b, 3.1, gallery - 0.45, o, PAINT.white, true)
          const push = (p: P2, j: number): P2 => [p[0] + (b[0] - a[0]) * j + o[0] * 0.05, p[1] + (b[1] - a[1]) * j + o[1] * 0.05]
          for (let j = 0; j <= 4; j++) {
            const [e, n] = push(a, j / 4)
            rail([e, 1.5, n], [e, 3.1, n], 0.09, PAINT.white)
          }
          for (const y of [1.5, 2.5, 3.1]) {
            const [p, q] = [push(a, 0), push(a, 1)]
            rail([p[0], y, p[1]], [q[0], y, q[1]], 0.08, PAINT.white)
          }
        }
        wall([a[0] - o[0] * 0.2, a[1] - o[1] * 0.2], [b[0] - o[0] * 0.2, b[1] - o[1] * 0.2], 0, gallery - 0.4, [-o[0], -o[1]], PAINT.precast)
      }
    }
  }

  // ---- The 2026 building: 23 precast frames, open floors, three stair towers ----
  {
    const plan = planOf(THIRD)
    const p = (u: number, d: number, y: number): P3 => {
      const [e, n] = plan.at(u, d)
      return [e, y, n]
    }
    const tier = THIRD.tiers[0]!
    const under = (d: number): number => tier.y[0] + (tier.y[1] - tier.y[0]) * d - 1.15
    const level = THIRD_FLOOR / LEVELS
    const [near, mid, far] = [0.2, 0.58, 0.95]
    for (let k = 0; k < FRAMES; k++) {
      const u = 0.004 + (0.992 * k) / (FRAMES - 1)
      for (const d of [near, mid, far]) beam(p(u, d, 0), p(u, d, under(d)), 0.6, 0.6, PAINT.precast, true)
      beam(p(u, 0.01, under(0.01) + 0.1), p(u, 0.99, under(0.99) + 0.1), 0.5, 1, PAINT.precast)
      for (let l = 1; l <= LEVELS; l++) beam(p(u, near - 0.06, l * level - 0.55), p(u, 1, l * level - 0.55), 0.45, 0.6, PAINT.precast)
    }
    const towers = [0.1, 0.5, 0.9]
    const half = 4.2 / plan.length
    for (let l = 1; l <= LEVELS; l++) {
      const y = l * level
      // The top floor is the gallery behind the vomitories and comes forward to meet them.
      const [d0, d1] = [l === LEVELS ? tier.mouth![1] / tier.rows : near - 0.08, 1]
      quad(frame, p(0, d0, y), p(1, d0, y), p(1, d1, y), p(0, d1, y), UP, PAINT.concrete, undefined, true)
      quad(frame, p(0, d0, y - 0.28), p(1, d0, y - 0.28), p(1, d1, y - 0.28), p(0, d1, y - 0.28), DOWN, PAINT.precast)
      for (const [d, s] of [[d0, -1], [d1, 1]] as const) quad(frame, p(0, d, y - 0.28), p(1, d, y - 0.28), p(1, d, y), p(0, d, y), [s, 0, 0], PAINT.precast)
      // Rails along the back, open where a stair arrives.
      let from = 0
      for (const t of [...towers, 1 + half]) {
        const to = Math.min(1, t - half)
        for (let j = 0; j < 6; j++) railing(p(from + ((to - from) * j) / 6, 0.995, y), p(from + ((to - from) * (j + 1)) / 6, 0.995, y))
        from = t + half
      }
    }
    // Dog-leg stairs: two flights per level, every level opens to them.
    const rise = THIRD_FLOOR / FLIGHTS
    for (const t of towers) {
      const base = plan.at(t, 1)
      const run = 2.6
      const lane = (i: number): [number, number] => (i % 2 ? [2.6, 4.6] : [0.35, 2.35])
      const q = (e: number, y: number, n: number): P3 => [base[0] + e, y, base[1] + n]
      for (let i = 0; i < FLIGHTS; i++) {
        const [e0, e1] = lane(i)
        const [n0, n1] = i % 2 ? [run, -run] : [-run, run]
        const [y0, y1] = [i * rise, (i + 1) * rise]
        solid.push(...[q(e0, y0, n0), q(e1, y0, n0), q(e1, y1, n1), q(e0, y0, n0), q(e1, y1, n1), q(e0, y1, n1)].flatMap((c) => [...toWorld(...c)]))
        const steps = 12
        for (let s = 0; s < steps; s++) {
          const [a, b] = [n0 + ((n1 - n0) * s) / steps, n0 + ((n1 - n0) * (s + 1)) / steps]
          const y = y0 + ((y1 - y0) * (s + 1)) / steps
          quad(frame, q(e0, y, a), q(e1, y, a), q(e1, y, b), q(e0, y, b), UP, PAINT.concrete)
          quad(frame, q(e0, y - (y1 - y0) / steps, a), q(e1, y - (y1 - y0) / steps, a), q(e1, y, a), q(e0, y, a), [0, 0, a - b], PAINT.precast)
        }
        quad(frame, q(e0, y0 - 0.25, n0), q(e1, y0 - 0.25, n0), q(e1, y1 - 0.25, n1), q(e0, y1 - 0.25, n1), DOWN, PAINT.precast)
        // Landing at the end of the flight, wide enough to turn.
        const end = Math.sign(n1)
        const [l0, l1] = [end * run, end * (run + 1.6)]
        const inside = i % 2 ? -0.3 : 0.2
        quad(frame, q(inside, y1, l0), q(4.8, y1, l0), q(4.8, y1, l1), q(inside, y1, l1), UP, PAINT.concrete, undefined, true)
        quad(frame, q(inside, y1 - 0.25, l0), q(4.8, y1 - 0.25, l0), q(4.8, y1 - 0.25, l1), q(inside, y1 - 0.25, l1), DOWN, PAINT.precast)
        railing(q(0.3, y1, l1), q(4.8, y1, l1))
        railing(q(4.8, y1, l1), q(4.8, y1, l0))
        const outer = i % 2 ? 4.7 : 0.3
        for (let j = 0; j < 3; j++) {
          const [f0, f1] = [j / 3, (j + 1) / 3]
          const h = (f: number): P3 => q(outer, y0 + (y1 - y0) * f + 1, n0 + (n1 - n0) * f)
          beam(h(f0), h(f1), 0.06, 0.06, PAINT.steel)
        }
      }
      for (const [e, n] of [[0.1, -4.4], [4.95, -4.4], [0.1, 4.4], [4.95, 4.4]] as const) beam(q(e, 0, n), q(e, THIRD_FLOOR + 3.2, n), 0.4, 0.4, PAINT.precast, true)
      quad(frame, q(-0.1, THIRD_FLOOR + 3.2, -4.6), q(5.2, THIRD_FLOOR + 3.2, -4.6), q(5.2, THIRD_FLOOR + 3.2, 4.6), q(-0.1, THIRD_FLOOR + 3.2, 4.6), UP, PAINT.precast)
      quad(frame, q(-0.1, THIRD_FLOOR + 3, -4.6), q(5.2, THIRD_FLOOR + 3, -4.6), q(5.2, THIRD_FLOOR + 3, 4.6), q(-0.1, THIRD_FLOOR + 3, 4.6), DOWN, PAINT.precast)
    }
    // The supporters' banner along the front.
    const banner = STRIPS.get('banner')!
    for (let k = 0; k < 24; k++) {
      const [t0, t1] = [k / 24, (k + 1) / 24]
      const [a, b] = [plan.at(0.17 + 0.66 * t0, -0.03), plan.at(0.17 + 0.66 * t1, -0.03)]
      const sag = (t: number): number => 0.16 * Math.sin(t * Math.PI * 8) ** 2
      quad(bowl, [a[0], 20.5 + sag(t0), a[1]], [b[0], 20.5 + sag(t1), b[1]], [b[0], 23.3 - sag(t1), b[1]], [a[0], 23.3 - sag(t0), a[1]], [-1, 0, 0], '#ffffff', [t0, v(banner.y + banner.h - 1), t1, v(banner.y + 1)])
    }
  }

  // ---- Cordiviola: press boxes and the white roof over the middle of the upper tier ----
  {
    const plan = planOf(STANDS[2]!)
    const [a, b] = [0.24, 0.76]
    const p = (u: number, d: number, y: number): P3 => {
      const [e, n] = plan.at(u, d)
      return [e, y, n]
    }
    const waves = 96
    const y = (d: number): number => 25.6 - (d - 0.5) * 1.6
    for (let k = 0; k < waves; k++) {
      const [u0, u1] = [a + ((b - a) * k) / waves, a + ((b - a) * (k + 1)) / waves]
      const [h0, h1] = k % 2 ? [0.22, 0] : [0, 0.22]
      for (const [out, drop, color] of [[UP, 0, '#c4cacb'], [DOWN, 0.12, '#aab4bb']] as const)
        quad(frame, p(u0, 0.5, y(0.5) + h0 - drop), p(u1, 0.5, y(0.5) + h1 - drop), p(u1, 1.03, y(1.03) + h1 - drop), p(u0, 1.03, y(1.03) + h0 - drop), out, color)
    }
    for (const d of [0.5, 0.75, 1.02])
      for (let k = 0; k < 12; k++) beam(p(a + ((b - a) * k) / 12, d, y(d) - 0.35), p(a + ((b - a) * (k + 1)) / 12, d, y(d) - 0.35), 0.2, 0.4, d === 0.5 ? PAINT.white : PAINT.blue)
    for (let k = 0; k <= 12; k++) {
      const u = a + ((b - a) * k) / 12
      beam(p(u, 1.0, 17), p(u, 1.0, y(1)), 0.35, 0.45, PAINT.blue)
      beam(p(u, 1.0, y(1) - 0.7), p(u, 0.5, y(0.5) - 0.5), 0.25, 0.55, PAINT.blue)
      beam(p(u, 0.99, 21.4), p(u, 0.72, y(0.72) - 0.6), 0.18, 0.25, PAINT.blue)
      if (k === 12) continue
      const u1 = a + ((b - a) * (k + 1)) / 12
      // Press boxes: a glazed front above the last rows.
      const [f0, f1] = [plan.at(u, 0.88), plan.at(u1, 0.88)]
      wall(f0, f1, 18.4, 20.3, [1, 0], PAINT.blue, true)
      wall(f0, f1, 20.3, 22, [1, 0], PAINT.glass)
      wall(f0, f1, 22, 22.6, [1, 0], PAINT.white)
      quad(frame, p(u, 0.87, 22.6), p(u1, 0.87, 22.6), p(u1, 1, 22.6), p(u, 1, 22.6), UP, PAINT.precast)
      wall(plan.at(u, 1.006), plan.at(u1, 1.006), 20, 22.6, [-1, 0], PAINT.white)
      rail([f0[0] + 0.06, 20.3, f0[1]], [f0[0] + 0.06, 22, f0[1]], 0.12, PAINT.white)
    }
  }

  // ---- Players' tunnel and benches, on the river side since 2023 ----
  {
    const front = 38.7
    for (const s of [-1, 1]) {
      box(front - 0.4, front + 7.5, 0, 2.6, s * 2.3 - 0.15, s * 2.3 + 0.15, PAINT.deep, true)
      // Folding yellow cover.
      for (let k = 0; k < 7; k++) box(front - 4.4 + k * 0.72, front - 3.68 + k * 0.72, 0, 2.4, s * 1.7 - 0.06, s * 1.7 + 0.06, k % 2 ? '#e0b010' : PAINT.yellow, true)
      // Benches: a low shelter with fifteen dark seats.
      const [n0, n1] = s > 0 ? [5, 18.5] : [-18.5, -5]
      box(front - 1.35, front - 1.25, 0, 1.9, n0, n1, PAINT.precast, true)
      box(front - 2.5, front - 1.2, 1.9, 1.98, n0, n1, PAINT.steel)
      for (let k = 0; k < 15; k++) {
        const n = n0 + 0.5 + k * 0.88
        box(front - 2.05, front - 1.55, 0.36, 0.48, n - 0.27, n + 0.27, PAINT.dark)
        box(front - 1.62, front - 1.5, 0.48, 1.35, n - 0.27, n + 0.27, k % 2 ? PAINT.deep : PAINT.dark)
      }
    }
    for (let k = 0; k < 7; k++) box(front - 4.4 + k * 0.72, front - 3.68 + k * 0.72, 2.4 + (k % 2) * 0.05, 2.48 + (k % 2) * 0.05, -1.76, 1.76, k % 2 ? '#e0b010' : PAINT.yellow)
    box(front + 1.5, front + 1.7, 2.6, 4.2, -2.4, 2.4, PAINT.deep)
    quad(frame, [front + 6, 0, -2.1], [front + 6, 0, 2.1], [front + 6, 2.6, 2.1], [front + 6, 2.6, -2.1], [-1, 0, 0], '#0c0f14')
  }

  // ---- Big screen behind the Génova end, on two blue pylons ----
  for (const e of [-13.4, 13.4]) {
    box(e - 1.1, e + 1.1, 0, 35, -91.1, -88.7, PAINT.blue, true)
    box(e - 1.25, e + 1.25, 35, 35.5, -91.3, -88.5, PAINT.deep)
  }
  box(-12.3, 12.3, 22.4, 34.4, -90.5, -89.4, PAINT.deep)
  for (let k = 0; k < 6; k++) {
    beam([-12.3 + k * 4.1, 19.4, -89.9], [-8.2 + k * 4.1, 22.4, -89.9], 0.16, 0.16, PAINT.steel)
    beam([-8.2 + k * 4.1, 19.4, -89.9], [-12.3 + k * 4.1, 22.4, -89.9], 0.16, 0.16, PAINT.steel)
  }
  beam([-12.3, 19.4, -89.9], [12.3, 19.4, -89.9], 0.3, 0.3, PAINT.steel)

  // ---- Floodlight pylons: a blue slab with a yellow ladder slot and a lattice head turned to the pitch ----
  for (const [e, n] of TOWERS) {
    const l = Math.hypot(e, n)
    const [fe, fn] = [-e / l, -n / l]
    const [se, sn] = [-fn, fe]
    const q = (side: number, y: number, ahead = 0): P3 => [e + se * side + fe * ahead, y, n + sn * side + fn * ahead]
    for (const s of [-1, 1]) beam(q(s * 1.15, 0), q(s * 1.15, TOWER_HEIGHT - 6), 1, 1.5, PAINT.blue, true)
    beam(q(0, 0), q(0, TOWER_HEIGHT - 6), 1.35, 0.35, PAINT.yellow)
    for (let y = 1.5; y < TOWER_HEIGHT - 6; y += 6.5) beam(q(-1.1, y), q(1.1, y), 1.45, 0.9, PAINT.blue)
    for (let r = 0; r < 8; r++) {
      const y = TOWER_HEIGHT - 6.4 + r * 1.05
      beam(q(-3.1, y, 0.5), q(3.1, y, 0.5), 0.14, 0.14, PAINT.dark)
      for (let k = 0; k < 7; k++) lamps.push({ position: toWorld(...q(-2.7 + k * 0.9, y + 0.42, 0.75)), yaw: heading(fe, fn), scale: [0.62, 0.5, 0.3], color: '#fff6dc' })
    }
    for (const s of [-3.1, 0, 3.1]) beam(q(s, TOWER_HEIGHT - 6.6, 0.4), q(s, TOWER_HEIGHT + 2, 0.4), 0.2, 0.2, PAINT.dark)
  }

  // ---- Gate arch over the car entrance from the river avenue ----
  for (const n of [-5.2, 8.4]) box(138.6, 139.8, 0, 6.6, n - 0.5, n + 0.5, PAINT.deep, true)
  box(138.7, 139.7, 5, 7.6, -5.9, 9.1, PAINT.deep)
  box(138.7, 139.7, 7.95, 10.2, -5.5, 8.7, PAINT.deep)

  // Corners: fence with an opening wide enough to walk in.
  const ends = STANDS.map((s) => planOf(s))
  for (const [a, b] of [[ends[0]!.at(0, 0.62), ends[2]!.at(1, 0.62)], [ends[0]!.at(1, 0.62), ends[3]!.at(0, 0.5)], [ends[1]!.at(0, 0.62), ends[3]!.at(1, 0.5)], [ends[1]!.at(1, 0.62), ends[2]!.at(0, 0.62)]] as const) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const mix = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t]
    const gap = Math.min(0.42, 2.4 / l)
    for (const [t0, t1] of [[0, 0.5 - gap], [0.5 + gap, 1]] as const) if ((t1 - t0) * l > 0.3) railing(mix(t0), mix(t1), 2.6, PAINT.blue)
  }

  return { bowl: bowl.buffers(), frame: frame.buffers(), rails, lamps, toWorld, heading, collider: collider() }
}

// ---------------------------------------------------------------------------------------------------------------------

/** Draws a word on a small grid, one cell per seat: true where a seat takes the letter's colour. */
export type Lettering = (text: string, across: number, up: number) => readonly boolean[]

/** Colour of every seat of a tier, row by row from the front; null where there is no seat (aisles, vomitories). */
export function seatColors(stand: Stand, tier: Tier, letters: Lettering): (string | null)[][] {
  const plan = planOf(stand)
  const across = seatsAlong(plan.length)
  const texts = stand.texts.filter((t) => t.tier === tier.name).map((t) => {
    const [c0, c1] = [Math.round(t.u[0] * across), Math.round(t.u[1] * across)]
    return { t, c0, c1, ink: letters(t.text, c1 - c0, t.rows[1] - t.rows[0]) }
  })
  return Array.from({ length: tier.rows }, (_, r) =>
    Array.from({ length: across }, (_, c) => {
      const u = (c + 0.5) / across
      const mouth = tier.mouth && r >= tier.mouth[0] && r < tier.mouth[1]
      // A vomitory's stairs climb beside and above it, not in front.
      if (isAisle(plan, tier, u) && (!tier.vomitories || r >= (tier.mouth?.[0] ?? 0) || u < 0.02 || u > 0.98)) {
        const wide = (tier.vomitories ?? []).some((q) => Math.abs(q.u - u) * plan.length < MOUTH_WIDTH / 2 + 0.05)
        if (mouth || !wide || r === tier.mouth?.[1]) return null
      }
      for (const { t, c0, c1, ink } of texts) {
        if (c >= c0 && c < c1 && r >= t.rows[0] && r < t.rows[1] && ink[(t.rows[1] - 1 - r) * (c1 - c0) + c - c0]) return t.ink
        if (t.field && u >= t.field.u[0] && u <= t.field.u[1] && r >= t.field.rows[0] && r < t.field.rows[1]) return t.field.color
      }
      // Directors' seats around the players' tunnel.
      if (stand.side === 'rio' && tier.name === 'low' && Math.abs(u - 0.5) * plan.length < 11 && r > 8) return '#4a97cf'
      return tier.color
    }),
  )
}

/** Every seat of the ground with its place in the world, for the close-up seats. */
export function seatSpots(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>, colors: (stand: Stand, tier: Tier) => (string | null)[][]): SeatSpot[] {
  const { toWorld, heading } = stadiumFrame(info)
  const out: SeatSpot[] = []
  for (const stand of [...STANDS, THIRD]) {
    const plan = planOf(stand)
    for (const tier of stand.tiers) {
      if (tier.kind !== 'seats') continue
      const grid = colors(stand, tier)
      const across = grid[0]!.length
      for (let c = 0; c < across; c++) {
        const u = (c + 0.5) / across
        const [a, b] = [plan.at(u, 0), plan.at(u, 1)]
        const yaw = heading(a[0] - b[0], a[1] - b[1])
        for (let r = 0; r < tier.rows; r++) {
          const color = grid[r]![c]
          if (!color) continue
          const d = tier.d[0] + ((tier.d[1] - tier.d[0]) * (r + 0.72)) / tier.rows
          const [x, y, z] = toWorld(a[0] + (b[0] - a[0]) * d, tier.y[0] + ((tier.y[1] - tier.y[0]) * r) / tier.rows, a[1] + (b[1] - a[1]) * d)
          out.push({ x, y, z, yaw, color })
        }
      }
    }
  }
  return out
}
