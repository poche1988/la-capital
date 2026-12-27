import { lift, minus, PAINT, UP, type ColosoKit } from './colosoKit'
import type { P2, P3 } from './stadiumKit'

/**
 * The club around El Coloso: covered arena, office tower, main entrance, members' kiosk, small arena, pools, courts,
 * perimeter fences and gates. Plans from OpenStreetMap, looks and heights from photographs: docs/COLOSO.md.
 * Same ground frame as coloso.ts.
 */

/** A way through a perimeter fence; the surveyed position, its number and how wide the opening is. */
export interface Gate {
  readonly at: P2
  readonly door?: string
  readonly width?: number
}
export interface Fence {
  readonly name: string
  readonly points: readonly P2[]
  /** Low wall with red posts and chain link, or black vertical bars. */
  readonly style: 'link' | 'bars' | 'wall'
  readonly gates: readonly Gate[]
}
export const FENCES: readonly Fence[] = [
  {
    name: 'Avenida Infante', style: 'bars',
    points: [[-60.1, -69.9], [-66.2, -67.3], [-76.8, -58.2], [-84, -52.1]],
    gates: [{ at: [-74.4, -60.3], door: '4A', width: 4.4 }],
  },
  {
    name: 'Avenida Infante, oeste', style: 'link',
    points: [[-92.6, -44.9], [-101.3, -36.2], [-108.6, -27.2]],
    gates: [{ at: [-101.3, -36.2], door: '4B', width: 4.4 }],
  },
  {
    name: 'Piletas', style: 'link',
    points: [[-117.6, -15.5], [-121.8, -9.8], [-125.4, -3], [-130.9, 7.4], [-132.6, 11.9], [-136, 21.2], [-138.4, 38.2], [-137.9, 59.4]],
    gates: [{ at: [-121.4, -10.4], door: '4B', width: 4 }],
  },
  {
    name: 'Estacionamiento noroeste', style: 'link',
    points: [[-137.9, 59.4], [-137.7, 63.6], [-134.9, 79.7], [-130.9, 90.3], [-124.2, 101.8], [-117.1, 110.8], [-113.7, 115.3], [-110.8, 115.1]],
    gates: [{ at: [-137.8, 61.6], door: '5', width: 4 }],
  },
  {
    name: 'Avenida Morcillo', style: 'link',
    points: [[-43.6, 131.3], [-19.1, 129.6], [10.9, 125.7], [28.1, 122.9], [71.4, 111.2], [71.4, 108.8]],
    gates: [{ at: [28.1, 122.9], door: '9', width: 5 }],
  },
  { name: 'Cancha de siete', style: 'link', points: [[71.2, 104.6], [70.9, 82.8], [40.5, 83.2]], gates: [{ at: [70.9, 86], width: 2.4 }] },
  {
    name: 'Avenida Lassaga', style: 'bars',
    points: [[81.4, 108.5], [95.6, 104.3], [140.5, 90.9], [153.6, 85.3], [157.7, 79.3], [159.7, 71.3], [157.5, 61.4], [153.1, 53.2], [140.8, 39.4], [119.7, 22.2], [111.6, 14.1], [99.5, -0.3], [90.8, -13.2], [83.1, -27.2], [73.7, -46.9], [62.7, -47.2]],
    gates: [{ at: [140.8, 39.4], door: '9', width: 6 }, { at: [106.5, 8], door: '1A', width: 4 }, { at: [94.4, -7.8], door: '1D', width: 4 }],
  },
  { name: 'Quincho', style: 'link', points: [[81.4, 104.6], [81.4, 64.1], [81.3, 52]], gates: [{ at: [81.4, 80], width: 3 }] },
  { name: 'Codo noreste', style: 'wall', points: [[81.4, 64.1], [71.4, 63.8], [65.3, 63.5]], gates: [{ at: [71.4, 63.8], width: 3 }] },
  { name: 'Playa de estacionamiento', style: 'wall', points: [[111.6, 14.1], [85.9, 14]], gates: [{ at: [90, 14], width: 3 }] },
  { name: 'Calle de la puerta 5', style: 'wall', points: [[-134.6, 59.4], [-94.5, 58.9]], gates: [] },
  { name: 'Natatorio', style: 'wall', points: [[-79.6, 42.6], [-79.4, 11.7]], gates: [{ at: [-79.5, 20], width: 3 }] },
]

/** Round members' office, with four numbered windows under a ring-shaped canopy, beside the main entrance. */
export const KIOSK = { at: [-47.2, 127.6], r: 3.1, ring: 5.6 } as const
export const ENTRANCE = { left: [-50.9, 124.7], right: [-58.2, 124.7] } as const
/** Curved glazed offices at the corner of the covered arena. */
export const OFFICE_TOWER = { at: [-65, 118.6], r: 6.4 } as const
export const ARENA = { e: [-102.7, -71.7], n: [63.7, 125.1] } as const

/** Splits a fence at its gates: stretches of wire, and the openings between them. */
export function stretches(f: Fence): { pieces: P2[][]; openings: { a: P2; b: P2; gate: Gate }[] } {
  const along = [0]
  const { points: p } = f
  for (let i = 1; i < p.length; i++) along.push(along[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]))
  const total = along[along.length - 1]!
  const at = (s: number): P2 => {
    let i = 1
    while (i < along.length - 1 && along[i]! < s) i++
    const t = (s - along[i - 1]!) / (along[i]! - along[i - 1]!)
    return [p[i - 1]![0] + (p[i]![0] - p[i - 1]![0]) * t, p[i - 1]![1] + (p[i]![1] - p[i - 1]![1]) * t]
  }
  const cuts = f.gates.map((gate) => {
    let [best, far] = [0, Infinity]
    for (let s = 0; s <= total; s += 0.25) {
      const [e, n] = at(s)
      const d = Math.hypot(e - gate.at[0], n - gate.at[1])
      if (d < far) [best, far] = [s, d]
    }
    const half = (gate.width ?? 4) / 2
    return { gate, s0: Math.max(0, best - half), s1: Math.min(total, best + half) }
  }).sort((x, y) => x.s0 - y.s0)
  const pieces: P2[][] = []
  let from = 0
  for (const cut of [...cuts, { s0: total, s1: total }]) {
    if (cut.s0 - from > 0.3) pieces.push([at(from), ...p.filter((_, i) => along[i]! > from + 0.05 && along[i]! < cut.s0 - 0.05), at(cut.s0)])
    from = cut.s1
  }
  return { pieces, openings: cuts.map(({ gate, s0, s1 }) => ({ a: at(s0), b: at(s1), gate })) }
}

export function colosoClub(kit: ColosoKit): void {
  perimeter(kit)
  arena(kit)
  entrance(kit)
  west(kit)
  east(kit)
}

function perimeter({ beam, wall, rail, wire, chain, bars, board, slab }: ColosoKit): void {
  for (const f of FENCES) {
    const { pieces, openings } = stretches(f)
    for (const piece of pieces)
      for (let i = 1; i < piece.length; i++) {
        const [a, b] = [piece[i - 1]!, piece[i]!]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (l < 0.05) continue
        const side: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
        const count = Math.max(1, Math.round(l / 3))
        const p = (t: number, o = 0): P2 => [a[0] + (b[0] - a[0]) * t + side[0] * o, a[1] + (b[1] - a[1]) * t + side[1] * o]
        const low = f.style === 'link' ? 0.75 : f.style === 'bars' ? 0.3 : 2.5
        const body = f.style === 'wall' ? PAINT.red : PAINT.black
        for (const s of [1, -1]) wall(p(0, 0.1 * s), p(1, 0.1 * s), 0, low, [side[0] * s, side[1] * s], body, s > 0)
        slab([p(0, 0.1), p(1, 0.1), p(1, -0.1), p(0, -0.1)], low, true, f.style === 'wall' ? PAINT.black : PAINT.soot)
        if (f.style === 'wall') continue
        // Which way is the club: the bent tops of the posts lean over the pavement.
        const mid = p(0.5)
        const out = side[0] * mid[0] + side[1] * mid[1] > 0 ? 1 : -1
        for (let k = 0; k < count; k++) {
          const [c, d] = [p(k / count), p((k + 1) / count)]
          if (f.style === 'link') {
            wire(chain, lift(c, low), lift(d, low), 1.85)
            beam(lift(c, 0), lift(c, 2.6), 0.16, 0.16, PAINT.red)
            const lean = (q: P2, t: number): P3 => [q[0] + side[0] * out * 0.4 * t, 2.6 + 0.42 * t, q[1] + side[1] * out * 0.4 * t]
            beam(lift(c, 2.6), lean(c, 1), 0.13, 0.13, PAINT.red)
            for (const t of [0.2, 0.55, 0.92]) rail(lean(c, t), lean(d, t), 0.022, '#8c9094')
          } else {
            wire(bars, lift(c, low), lift(d, low), 2.1)
            beam(lift(c, 0), lift(c, 2.5), 0.11, 0.11, PAINT.black)
            rail(lift(c, 2.4), lift(d, 2.4), 0.06, PAINT.black)
          }
        }
        beam(lift(b, 0), lift(b, 2.55), 0.16, 0.16, f.style === 'link' ? PAINT.red : PAINT.black)
      }
    // Gates stand open: two red posts, both leaves folded back, and the number on a beam.
    for (const { a, b, gate } of openings) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      let out: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
      if (out[0] * a[0] + out[1] * a[1] < 0) out = [-out[0], -out[1]]
      for (const p of [a, b]) {
        beam(lift(p, 0), lift(p, 3.3), 0.4, 0.4, PAINT.red, true)
        const q: P2 = [p[0] - out[0] * l * 0.48, p[1] - out[1] * l * 0.48]
        wire(bars, lift(p, 0.1), lift(q, 0.1), 2.5)
        for (const y of [0.12, 2.55]) rail(lift(p, y), lift(q, y), 0.07, PAINT.black)
        rail(lift(q, 0), lift(q, 2.6), 0.07, PAINT.black)
      }
      if (!gate.door) continue
      beam(lift(a, 3.15), lift(b, 3.15), 0.3, 0.42, PAINT.red)
      const m: P2 = [(a[0] + b[0]) / 2 + out[0] * 0.2, (a[1] + b[1]) / 2 + out[1] * 0.2]
      // Left and right as read from the street.
      const r: P2 = [-out[1] * 0.55, out[0] * 0.55]
      wall([m[0] + r[0] - out[0] * 0.05, m[1] + r[1] - out[1] * 0.05], [m[0] - r[0] - out[0] * 0.05, m[1] - r[1] - out[1] * 0.05], 2.95, 4.05, [-out[0], -out[1]], PAINT.red)
      board('door' + gate.door, [m[0] - r[0], m[1] - r[1]], [m[0] + r[0], m[1] + r[1]], 2.95, 4.05, out)
    }
  }
}

/** The 1978 covered arena: two barrel vaults over black panels in red frames, lower wings on both sides. */
function arena({ frame, quad, beam, box, wall, board, pane, drum, disc, slab, glass }: ColosoKit): void {
  const [e0, e1] = ARENA.e
  const [n0, n1] = ARENA.n
  const facade = (a: P2, b: P2, height: number, bays: number, out: P2, skip: readonly number[] = []): void => {
    const p = (t: number, o = 0): P2 => [a[0] + (b[0] - a[0]) * t + out[0] * o, a[1] + (b[1] - a[1]) * t + out[1] * o]
    for (let k = 0; k <= bays; k++) {
      const [q, r] = [p(k / bays, 0.35), p((k + 1) / bays, 0.35)]
      beam(lift(q, 0), lift(q, height + 0.4), 0.55, 1.1, PAINT.red, true)
      if (k === bays) continue
      wall(p(k / bays), p((k + 1) / bays), skip.includes(k) ? 2.6 : 0, height, out, PAINT.black, true)
      for (const y of [3.1, 6.2]) beam(lift(q, y), lift(r, y), 0.6, 0.35, PAINT.red)
      if (!skip.includes(k)) for (const y of [3.6, 6.6]) if (y + 1.6 < height) pane(p((k + 0.15) / bays, 0.03), p((k + 0.85) / bays, 0.03), y, y + 1.9, out)
    }
    beam(lift(p(0, 0.2), height + 0.2), lift(p(1, 0.2), height + 0.2), 0.9, 0.7, '#c9c8c3')
  }
  const vault = (from: number, to: number, eave: number, rise: number): void => {
    const sides = 22
    const p = (k: number, n: number, lower = 0): P3 => {
      const t = k / sides
      // Slightly flattened arc.
      return [e0 - 0.6 + (e1 - e0 + 1.2) * t, eave + rise * Math.sin(Math.PI * t) ** 0.82 - lower, n]
    }
    for (let k = 0; k < sides; k++) {
      const out: P3 = [Math.cos(Math.PI * ((k + 0.5) / sides)) * -1, 1, 0]
      for (let j = 0; j < 5; j++) {
        const [a, b] = [from + ((to - from) * j) / 5, from + ((to - from) * (j + 1)) / 5]
        quad(frame, p(k, a), p(k + 1, a), p(k + 1, b), p(k, b), out, j % 2 ? '#bcbdbd' : '#c6c7c6', undefined, j === 0)
      }
      quad(frame, p(k, from, 0.25), p(k + 1, from, 0.25), p(k + 1, to, 0.25), p(k, to, 0.25), minus(out), PAINT.soot)
      for (const [n, s] of [[from, -1], [to, 1]] as const) {
        quad(frame, p(k, n, 0.3), p(k + 1, n, 0.3), p(k + 1, n), p(k, n), [0, 0, s], '#d6d5d0')
        // Black lunettes, set back under the edge of the vault.
        const m = n - s * 0.9
        const [a, b] = [p(k, m), p(k + 1, m)]
        quad(frame, [a[0], eave - 0.6, m], [b[0], eave - 0.6, m], b, a, [0, 0, s], PAINT.black)
      }
    }
    // Rows of roof lights along the crown.
    for (let n = from + 3; n < to - 2; n += 2.4) for (const e of [-1.6, 1.6]) box((e0 + e1) / 2 + e - 0.6, (e0 + e1) / 2 + e + 0.6, eave + rise - 0.1, eave + rise + 0.08, n, n + 1.2, PAINT.glass)
  }
  vault(n0 - 0.8, 94.5, 9.4, 5)
  vault(94.5, n1 + 0.8, 11, 6.4)
  facade([e0, n0], [e1, n0], 9.3, 6, [0, -1])
  facade([e1, n1], [e0, n1], 10.6, 7, [0, 1], [3])
  for (const [e, s] of [[e0, -1], [e1, 1]] as const) {
    facade([e, n0], [e, 75], 9.3, 2, [s, 0])
    facade([e, 114.6], [e, n1], 10.6, 2, [s, 0])
    wall([e, 75], [e, 94.5], 7, 9.6, [s, 0], PAINT.black, true)
    wall([e, 94.5], [e, 114.6], 7, 11, [s, 0], PAINT.black, true)
    for (let n = 77; n < 114; n += 5.2) beam([e + s * 0.25, 7.4, n], [e + s * 0.25, n < 94.5 ? 9.4 : 10.8, n], 0.5, 0.9, PAINT.red)
  }
  // Red buttresses that thicken towards the ground on the south side.
  for (let k = 0; k <= 6; k++) beam([e0 + ((e1 - e0) * k) / 6, 0, n0 - 1.5], [e0 + ((e1 - e0) * k) / 6, 5.6, n0 - 0.35], 0.5, 0.6, PAINT.red)
  board('populares', [-99.4, n1 + 0.95], [-103.6, n1 + 0.95], 3, 3.9, [0, 1])
  // Way in on the north side.
  for (const s of [-1, 1]) box(-87.2 + s * 1.9 - 0.12, -87.2 + s * 1.9 + 0.12, 0, 2.6, n1 - 0.4, n1 + 0.2, PAINT.red)
  wall([-89.2, n1 - 0.35], [-85.2, n1 - 0.35], 0, 2.6, [0, 1], '#101114', true)

  // Two-storey wings: red frames, dark glass, flat roofs.
  const wing = (a: P2, b: P2, out: P2, inner: number, height: number, bays: number, shop = false): void => {
    const p = (t: number, o = 0): P2 => [a[0] + (b[0] - a[0]) * t + out[0] * o, a[1] + (b[1] - a[1]) * t + out[1] * o]
    slab([p(0, 0.3), p(1, 0.3), p(1, -inner), p(0, -inner)], height, true, '#8f8f8d', true)
    for (const t of [0, 1]) for (const s of [1, -1]) wall(p(t), p(t, -inner), 0, height, [((b[0] - a[0]) * (t ? 1 : -1)) * s, ((b[1] - a[1]) * (t ? 1 : -1)) * s], PAINT.black, s > 0)
    for (let k = 0; k <= bays; k++) {
      const q = p(k / bays, 0.1)
      beam(lift(q, 0), lift(q, height + 0.3), 0.45, 0.6, PAINT.red, true)
      if (k === bays) continue
      const r = p((k + 1) / bays, 0.1)
      for (const [y, h] of [[3.5, 0.55], [height, 0.7]] as const) beam(lift(q, y), lift(r, y), 0.5, h, PAINT.red)
      const [c, d] = [p(k / bays), p((k + 1) / bays)]
      const door = shop && k === 4
      wall(c, d, door ? 2.6 : 0, 0.9 + (door ? 2.3 : 0), out, PAINT.black, true)
      pane(c, d, door ? 0 : 0.9, door ? 2.6 : 3.2, out, true)
      pane(c, d, 4.3, height - 0.35, out, true)
      wall(c, d, 3.2, 4.3, out, PAINT.black)
      for (const t of [0.33, 0.66]) beam(lift(p((k + t) / bays, 0.04), 0.9), lift(p((k + t) / bays, 0.04), height - 0.35), 0.07, 0.07, PAINT.black)
    }
  }
  wing([-61.3, 74.3], [-61.2, 114.5], [1, 0], 10.3, 7.4, 8, true)
  wing([-111, 114.9], [-111.2, 75], [-1, 0], 8.7, 7.4, 8)
  board('shop', [-60.85, 101.6], [-60.85, 106], 3.05, 4.05, [1, 0])
  // Offices by gate 5: red frames and a round black tower with a glazed foot.
  wing([-120.6, 71.7], [-113.6, 71.7], [0, -1], 4.9, 7.2, 2)
  wing([-120.6, 76.6], [-120.6, 71.7], [-1, 0], 9.4, 7.2, 1)
  wall([-120.6, 76.6], [-111.2, 76.6], 0, 7.2, [0, 1], PAINT.black, true)
  const [tower, r]: [P2, number] = [[-109.9, 70.4], 3.5]
  drum(frame, tower, r + 0.1, 0, 1, PAINT.red, true)
  drum(glass, tower, r, 1, 4.6, PAINT.glass)
  drum(frame, tower, r + 0.25, 4.6, 5.6, PAINT.red)
  drum(glass, tower, r, 5.6, 7, PAINT.glass)
  drum(frame, tower, r + 0.12, 7, 11.4, PAINT.black)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    beam([tower[0] + Math.cos(a) * (r + 0.04), 1, tower[1] + Math.sin(a) * (r + 0.04)], [tower[0] + Math.cos(a) * (r + 0.04), 7, tower[1] + Math.sin(a) * (r + 0.04)], 0.09, 0.09, PAINT.black)
  }
  disc(tower, 0, r + 0.1, 11.4, true, PAINT.soot)
  drum(frame, [-114.6, 100.7], 3.1, 0, 7.8, PAINT.red, true)
  disc([-114.6, 100.7], 0, 3.1, 7.8, true, PAINT.soot)
}

/** Avenida Morcillo: curved offices, main entrance with its sign, and the members' kiosk. */
function entrance({ frame, glass, beam, box, rail, board, drum, disc, wire, bars }: ColosoKit): void {
  const { at: t, r } = OFFICE_TOWER
  drum(frame, t, r + 0.12, 0, 2.3, PAINT.red, true, false, 32)
  drum(glass, t, r, 2.3, 7.2, PAINT.glass, false, false, 32)
  drum(frame, t, r + 0.3, 7.2, 8.7, PAINT.red, false, false, 32)
  disc(t, r - 0.1, r + 0.3, 7.2, false, PAINT.deep, 32)
  disc(t, 0, r + 0.3, 8.7, true, PAINT.soot, 32)
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2
    const [e, n] = [t[0] + Math.cos(a) * (r + 0.05), t[1] + Math.sin(a) * (r + 0.05)]
    beam([e, 2.3, n], [e, 7.2, n], 0.1, 0.1, PAINT.black)
    const b = ((k + 1) / 32) * Math.PI * 2
    for (const y of [3.4, 4.8, 6.2]) rail([e, y, n], [t[0] + Math.cos(b) * (r + 0.05), y, t[1] + Math.sin(b) * (r + 0.05)], 0.07, PAINT.black)
  }
  // Link between the tower and the arena.
  box(-71.2, -62, 0, 8, 113.9, 116, PAINT.black, true)
  box(-71.4, -61.9, 7.9, 8.5, 113.7, 116.2, PAINT.red)

  const [left, right] = [ENTRANCE.left, ENTRANCE.right]
  const n = left[1]
  for (const e of [left[0], (left[0] + right[0]) / 2, right[0]]) beam([e, 0, n], [e, 3.3, n], 0.35, 0.35, PAINT.black, true)
  box(right[0] - 0.2, left[0] + 0.3, 3.1, 3.7, n - 0.45, n + 0.45, PAINT.red)
  box(right[0] - 0.1, left[0] + 0.2, 3.7, 6.35, n - 0.15, n + 0.1, PAINT.black)
  board('gate', [left[0] - 1.9, n + 0.12], [right[0] + 0.1, n + 0.12], 3.85, 6.2, [0, 1])
  board('shield', [left[0] + 0.5, n + 0.36], [left[0] - 2.1, n + 0.36], 3.1, 6.5, [0, 1])
  // Black leaves folded back, so members can come and go.
  for (const e of [left[0] - 0.2, right[0] + 0.2]) {
    wire(bars, [e, 0.1, n], [e, 0.1, n - 2.2], 2.6)
    rail([e, 2.7, n], [e, 2.7, n - 2.2], 0.08, PAINT.black)
  }
  for (const e of [-53.6, -55.4]) {
    rail([e, 0, n - 2.4], [e, 1, n - 2.4], 0.09, PAINT.bright)
    rail([e, 1, n - 2.4], [e, 1, n - 4.2], 0.09, PAINT.bright)
    rail([e, 0, n - 4.2], [e, 1, n - 4.2], 0.09, PAINT.bright)
  }

  const c = KIOSK.at
  const point = (a: number, d: number): P2 => [c[0] + Math.sin(a) * d, c[1] + Math.cos(a) * d]
  drum(frame, c, KIOSK.r, 0, 2.9, PAINT.black, true)
  drum(frame, c, KIOSK.r + 0.02, 2.9, 3.7, PAINT.red)
  disc(c, 0, KIOSK.r, 3.7, true, PAINT.soot)
  // Ring canopy: a red hoop on black fins that spring from the wall.
  drum(frame, c, KIOSK.ring, 3.25, 4.05, PAINT.red, false, false, 28)
  drum(frame, c, KIOSK.ring - 0.75, 3.25, 4.05, PAINT.red, false, true, 28)
  disc(c, KIOSK.ring - 0.75, KIOSK.ring, 4.05, true, PAINT.bright, 28)
  disc(c, KIOSK.ring - 0.75, KIOSK.ring, 3.25, false, PAINT.deep, 28)
  for (let k = 0; k < 14; k++) {
    const a = ((k + 0.5) / 14) * Math.PI * 2
    beam(lift(point(a, KIOSK.r + 0.12), 0), lift(point(a, KIOSK.r + 0.12), 3.1), 0.2, 0.2, PAINT.black)
    beam(lift(point(a, KIOSK.r), 3.35), lift(point(a, KIOSK.ring - 0.6), 3.7), 0.2, 0.42, PAINT.black)
  }
  // Windows 4 to 1, left to right from the pavement, with a shelf below.
  ;['4', '3', '2', '1'].forEach((k, i) => {
    const a = (1.5 - i) * ((Math.PI * 2) / 14)
    const o: P2 = [Math.sin(a), Math.cos(a)]
    const m = point(a, KIOSK.r + 0.06)
    const side: P2 = [o[1] * 0.52, -o[0] * 0.52]
    board('window' + k, [m[0] + side[0], m[1] + side[1]], [m[0] - side[0], m[1] - side[1]], 1.05, 3.05, o)
    const s = point(a, KIOSK.r + 0.28)
    beam([s[0] + side[0] * 1.5, 1, s[1] + side[1] * 1.5], [s[0] - side[0] * 1.5, 1, s[1] - side[1] * 1.5], 0.4, 0.08, PAINT.black)
  })
  board('members', [c[0] + 1.7, c[1] + KIOSK.ring + 0.03], [c[0] - 1.7, c[1] + KIOSK.ring + 0.03], 3.32, 3.98, [0, 1])
  // Barrier along the pavement.
  for (let e = -57; e < -51; e += 2.6) {
    rail([e, 0, 129.6], [e, 1, 129.6], 0.09, PAINT.black)
    for (const y of [0.55, 1]) rail([e, y, 129.6], [e + 1.8, y, 129.6], 0.07, PAINT.black)
    rail([e + 1.8, 0, 129.6], [e + 1.8, 1, 129.6], 0.09, PAINT.black)
  }
}

/** Between the Visera and Avenida Infante: small arena, pools, sheds, basketball court. */
function west({ frame, quad, beam, box, wall, rail, board, decal, slab }: ColosoKit): void {
  // Small arena: a black box with a red edge and the shield painted on its roof.
  const [e0, e1, n0, n1] = [-99.9, -79.4, -20, 11.6]
  for (const [a, b, o] of [[[e0, n0], [e1, n0], [0, -1]], [[e0, n1], [e1, n1], [0, 1]], [[e0, n0], [e0, n1], [-1, 0]], [[e1, n0], [e1, n1], [1, 0]]] as const) {
    wall(a, b, 0, 6.3, o, PAINT.black, true)
    const p = (t: number, y: number): P3 => [a[0] + (b[0] - a[0]) * t + o[0] * 0.1, y, a[1] + (b[1] - a[1]) * t + o[1] * 0.1]
    beam(p(0, 6.6), p(1, 6.6), 0.45, 0.8, PAINT.red)
    for (let k = 0; k <= 6; k++) beam(p(k / 6, 0), p(k / 6, 6.3), 0.4, 0.4, PAINT.red)
    for (let k = 0; k < 6; k++) wall([p((k + 0.2) / 6, 0)[0], p((k + 0.2) / 6, 0)[2]], [p((k + 0.8) / 6, 0)[0], p((k + 0.8) / 6, 0)[2]], 4.4, 5.6, o, PAINT.glass)
  }
  slab([[e0, n0], [e1, n0], [e1, n1], [e0, n1]], 6.75, true, '#26282d', true)
  // Painted on the roof, to be read from the stadium.
  decal('micro', [e1 - 0.6, 6.8, n0 + 0.6], [e1 - 0.6, 6.8, n1 - 0.6], [e0 + 0.6, 6.8, n1 - 0.6], [e0 + 0.6, 6.8, n0 + 0.6], UP)
  wall([e1 + 0.06, -2.9], [e1 + 0.06, 0.1], 0, 2.7, [1, 0], '#101114')

  // Heated pool under a white vaulted tent.
  const profile: readonly P2[] = [[25.7, 3], [27.6, 5.4], [30.2, 7], [33.1, 7.6], [36, 7], [38.7, 5.4], [40.6, 3]]
  const [w0, w1] = [-130, -80.7]
  for (let k = 0; k < 6; k++) {
    const [a, b] = [profile[k]!, profile[k + 1]!]
    const out: P3 = [0, b[0] - a[0], a[1] - b[1]]
    for (let j = 0; j < 8; j++) {
      const [x, y] = [w0 + ((w1 - w0) * j) / 8, w0 + ((w1 - w0) * (j + 1)) / 8]
      quad(frame, [x, a[1], a[0]], [y, a[1], a[0]], [y, b[1], b[0]], [x, b[1], b[0]], out, j % 2 ? '#e4e6e6' : '#eef0ef')
      beam([x, a[1] + 0.03, a[0]], [x, b[1] + 0.03, b[0]], 0.16, 0.08, '#cfd3d3')
    }
    for (const [e, s] of [[w0, -1], [w1, 1]] as const) quad(frame, [e, 3, a[0]], [e, 3, b[0]], [e, b[1], b[0]], [e, a[1], a[0]], [s, 0, 0], '#dfe2e2')
  }
  for (const [n, s] of [[25.7, -1], [40.6, 1]] as const) {
    wall([w0, n], [w1, n], 0, 3, [0, s], '#dfe2e2', true)
    for (let j = 0; j < 8; j++) wall([w0 + 1 + j * 6.16, n + s * 0.03], [w0 + 5 + j * 6.16, n + s * 0.03], 0.9, 2.4, [0, s], '#a9c0c8')
  }
  for (const [e, s] of [[w0, -1], [w1, 1]] as const) wall([e, 25.7], [e, 40.6], 0, 3, [s, 0], '#dfe2e2', true)
  // Green sun terraces beside the tent.
  for (const [x0, x1, y0, y1] of [[-129, -88, 42.2, 52.6], [-98.6, -80.6, 13, 24.6]] as const) slab([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0.055, true, '#3f8f78')
  // Changing rooms, pergola and the bar by the outdoor pool.
  box(-86.9, -83.4, 0, 3, 42.8, 53.6, PAINT.white, true)
  box(-87.1, -83.2, 3, 3.2, 42.6, 53.6, '#f0f0ec')
  box(-94.7, -79.6, 2.9, 3.1, 53.4, 58.9, '#f0f0ec')
  for (let e = -94.3; e <= -79.8; e += 3.6) for (const n of [53.8, 58.5]) beam([e, 0, n], [e, 2.9, n], 0.16, 0.16, PAINT.white, true)
  for (let k = 0; k < 9; k++) {
    // Red parasols and tables on the green terrace.
    const [e, n] = [-125 + (k % 5) * 6.4, k < 5 ? 46 : 51]
    beam([e, 0, n], [e, 2.3, n], 0.06, 0.06, PAINT.white)
    for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) quad(frame, [e, 2.6, n], [e + (x - z) * 1.1, 2.1, n + (z + x) * 1.1], [e + x * 1.2, 2.08, n + z * 1.2], [e + (x + z) * 1.1, 2.1, n + (z - x) * 1.1], UP, k % 3 ? PAINT.bright : PAINT.white)
    box(e - 0.45, e + 0.45, 0.68, 0.74, n - 0.45, n + 0.45, PAINT.white)
  }

  // Two small red buildings on the fence line.
  for (const [ring, key] of [[[[-80, -47.3], [-84, -52.1], [-92.6, -44.9], [-88.6, -40.1]], 'poster'], [[[-103.9, -22.5], [-108.6, -27.2], [-117.6, -15.5], [-109.5, -14.1]], '']] as [P2[], string][]) {
    const c: P2 = [ring.reduce((s, p) => s + p[0], 0) / 4, ring.reduce((s, p) => s + p[1], 0) / 4]
    const grow = (p: P2, k: number): P2 => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % 4]!
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      let o: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
      if (o[0] * (a[0] - c[0]) + o[1] * (a[1] - c[1]) < 0) o = [-o[0], -o[1]]
      wall(a, b, 0, 3.4, o, PAINT.red, true)
      wall(grow(a, 1.08), grow(b, 1.08), 3.3, 3.65, o, '#e9e8e2')
      if (key && i === 3) {
        const p = (t: number): P2 => [b[0] + (a[0] - b[0]) * t + o[0] * 0.05, b[1] + (a[1] - b[1]) * t + o[1] * 0.05]
        const flip = (b[0] - a[0]) * o[1] - (b[1] - a[1]) * o[0] > 0
        board(key, p(flip ? 0.2 : 0.8), p(flip ? 0.8 : 0.2), 1, 3, o)
      }
    })
    const lid = ring.map((p) => grow(p, 1.08)) as unknown as [P2, P2, P2, P2]
    slab(lid, 3.65, true, '#e9e8e2', true)
    slab(lid, 3.3, false, PAINT.white)
  }

  // Basketball court.
  const [c0, c1, d0, d1] = [-124.4, -100.6, -4.6, 11.4]
  slab([[c0, d0], [c1, d0], [c1, d1], [c0, d1]], 0.05, true, '#2e7d5b')
  const line = (a: P2, b: P2): void => {
    const [x0, x1, y0, y1] = [Math.min(a[0], b[0]) - 0.04, Math.max(a[0], b[0]) + 0.04, Math.min(a[1], b[1]) - 0.04, Math.max(a[1], b[1]) + 0.04]
    slab([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0.062, true, '#f2f2ee')
  }
  const [a0, a1, b0, b1] = [c0 + 1, c1 - 1, d0 + 1.4, d1 - 1.4]
  line([a0, b0], [a1, b0])
  line([a0, b1], [a1, b1])
  line([a0, b0], [a0, b1])
  line([a1, b0], [a1, b1])
  line([(a0 + a1) / 2, b0], [(a0 + a1) / 2, b1])
  const m = (d0 + d1) / 2
  for (const [e, s] of [[a0, 1], [a1, -1]] as const) {
    line([e + s * 5.8, m - 2.4], [e + s * 5.8, m + 2.4])
    for (const k of [-2.4, 2.4]) line([e, m + k], [e + s * 5.8, m + k])
    beam([e - s * 0.6, 0, m], [e - s * 0.6, 3.4, m], 0.2, 0.2, PAINT.black, true)
    beam([e - s * 0.6, 3.3, m], [e + s * 0.9, 3.4, m], 0.12, 0.12, PAINT.black)
    box(e + s * 0.9 - 0.04, e + s * 0.9 + 0.04, 2.9, 3.95, m - 0.9, m + 0.9, '#f2f2ee')
    for (const [x, z] of [[0.15, -0.23], [0.6, -0.23], [0.15, 0.23]] as const) rail([e + s * (0.9 + x), 3.05, m + z], x === 0.6 ? [e + s * 1.5, 3.05, m + 0.23] : [e + s * 1.5, 3.05, m + z], 0.03, PAINT.bright)
  }
}

/** Behind the Maxi Rodríguez and Messi tiers: ticket office, seven-a-side pitch, picnic roof, car park. */
function east({ beam, box, wall, board, slab, wire, chain }: ColosoKit): void {
  box(71.4, 81.4, 0, 3, 104.7, 108.6, PAINT.black, true)
  box(71, 81.8, 3, 3.45, 104.3, 109, PAINT.red)
  board('tickets', [79.6, 108.68], [75.4, 108.68], 2.1, 2.95, [0, 1])
  for (const e of [73, 75.6, 78.2]) wall([e, 108.64], [e + 1.3, 108.64], 1, 2, [0, 1], PAINT.precast)
  board('door7', [72.9, 109.06], [72, 109.06], 3.5, 4.4, [0, 1])

  // Seven-a-side pitch inside a tall net.
  const [e0, e1, n0, n1] = [42.2, 69.6, 84.4, 104.9]
  const line = (x0: number, x1: number, y0: number, y1: number): void => slab([[x0 - 0.05, y0 - 0.05], [x1 + 0.05, y0 - 0.05], [x1 + 0.05, y1 + 0.05], [x0 - 0.05, y1 + 0.05]], 0.05, true, '#eef0ea')
  line(e0, e1, n0, n0)
  line(e0, e1, n1, n1)
  line(e0, e0, n0, n1)
  line(e1, e1, n0, n1)
  line((e0 + e1) / 2, (e0 + e1) / 2, n0, n1)
  const m = (n0 + n1) / 2
  for (const [e, s] of [[e0, 1], [e1, -1]] as const) {
    line(e + s * 5, e + s * 5, m - 5, m + 5)
    for (const k of [-5, 5]) line(Math.min(e, e + s * 5), Math.max(e, e + s * 5), m + k, m + k)
    for (const k of [-2, 2]) beam([e, 0, m + k], [e, 2, m + k], 0.1, 0.1, PAINT.white, true)
    beam([e, 2, m - 2], [e, 2, m + 2], 0.1, 0.1, PAINT.white)
  }
  for (const [a, b] of [[[41.3, 83.6], [41.3, 105.9]], [[41.3, 105.9], [70.6, 105.9]]] as const) {
    wire(chain, lift(a, 0), lift(b, 0), 3.6)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let s = 0; s <= l + 0.1; s += l / 6) beam([a[0] + ((b[0] - a[0]) * s) / l, 0, a[1] + ((b[1] - a[1]) * s) / l], [a[0] + ((b[0] - a[0]) * s) / l, 3.7, a[1] + ((b[1] - a[1]) * s) / l], 0.09, 0.09, PAINT.black)
  }

  // Picnic ground: a long tiled roof and tables.
  box(90.6, 113, 3.1, 3.35, 53.2, 64, '#a2563f')
  for (const e of [91, 98.2, 105.4, 112.6]) for (const n of [53.7, 63.5]) beam([e, 0, n], [e, 3.1, n], 0.28, 0.28, PAINT.white, true)
  for (let e = 93; e < 111; e += 4.4) for (const n of [56.3, 60.8]) {
    box(e, e + 2, 0.7, 0.78, n - 0.4, n + 0.4, PAINT.precast)
    for (const s of [-0.85, 0.85]) box(e, e + 2, 0.4, 0.47, n + s - 0.15, n + s + 0.15, PAINT.precast)
    box(e + 0.8, e + 1.2, 0, 0.7, n - 0.2, n + 0.2, PAINT.concrete)
  }

  // Bays of both car parks.
  for (let e = 86; e < 132; e += 2.6) {
    if (e < 118) slab([[e, 25.5], [e + 0.1, 25.5], [e + 0.1, 30.5], [e, 30.5]], 0.06, true, '#e8e8e4')
    slab([[e, 46.5], [e + 0.1, 46.5], [e + 0.1, 51.5], [e, 51.5]], 0.06, true, '#e8e8e4')
  }
  for (let n = 82; n < 106; n += 2.6) slab([[-118, n], [-112.8, n], [-112.8, n + 0.1], [-118, n + 0.1]], 0.06, true, '#e8e8e4')
}
