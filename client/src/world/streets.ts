/**
 * Finds places by address: "Pellegrini 1500", "Córdoba y San Martín" or just a street. Pure functions with no imports,
 * shared with the offline world generator (tools/worldgen/src/streets.ts writes the directory).
 */
export interface Street {
  /** Name, and other names it goes by. */
  readonly n: string
  readonly a?: readonly string[]
  /** Widest roadway, metres. */
  readonly w: number
  /** Centrelines, flat [x, z, ...]. */
  readonly l: readonly (readonly number[])[]
  /** House numbers on the sidewalk, flat [number, x, z, ...] in ascending order. */
  readonly h: readonly number[]
}

export interface Place {
  readonly label: string
  readonly x: number
  readonly z: number
}

/** On the sidewalk by the kerb: trees and lamps stand 1.3 m in, and narrow sidewalks leave little more. */
export const KERB = 0.6
/** Two centrelines this close meet at a corner. */
const CORNER = 12
/** Beyond the last number of a street by more than this, the address does not exist. */
const NUMBER_SLACK = 100

const SHORT: Record<string, string> = {
  gral: 'general', cnel: 'coronel', dr: 'doctor', pte: 'presidente', ing: 'ingeniero', cap: 'capitan', tte: 'teniente', sta: 'santa', sto: 'santo', pto: 'puerto', alte: 'almirante', gdor: 'gobernador',
}
/** Words that never tell two streets apart. */
const FILLER = new Set(['av', 'avda', 'avenida', 'bv', 'blvd', 'boulevard', 'bulevar', 'calle', 'pje', 'pasaje', 'peatonal', 'de', 'del'])

export function words(text: string): string[] {
  const all = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((w) => SHORT[w] ?? w)
  const telling = all.filter((w) => !FILLER.has(w))
  return telling.length ? telling : all
}

/** Position of a house number: between the nearest known ones on its side of the street. Null past the ends. */
export function alongNumbers(h: readonly number[], number: number): { x: number; z: number } | null {
  let below = -1
  let above = -1
  let near = -1
  for (let i = 0; i + 2 < h.length; i += 3) {
    const n = h[i]!
    if (near < 0 || Math.abs(n - number) < Math.abs(h[near]! - number)) near = i
    if (n % 2 !== number % 2) continue
    if (n <= number) below = i
    if (n >= number && above < 0) above = i
  }
  if (near < 0) return null
  const at = (i: number) => ({ x: h[i + 1]!, z: h[i + 2]! })
  if (below >= 0 && above >= 0) {
    const [a, b] = [at(below), at(above)]
    const span = h[above]! - h[below]!
    // Straight in between only if both ends are on the same stretch of street.
    if (Math.hypot(a.x - b.x, a.z - b.z) <= span * 1.6 + 30) {
      const t = span ? (number - h[below]!) / span : 0
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
    }
  }
  return Math.abs(h[near]! - number) <= NUMBER_SLACK ? at(near) : null
}

/** How well a street answers to the typed words: 0 = not at all. The last word may be unfinished. */
function match(street: Street, query: readonly string[]): number {
  let best = 0
  for (const name of [street.n, ...(street.a ?? [])]) {
    const own = words(name)
    if (!query.every((q) => own.some((w) => w.startsWith(q)))) continue
    const whole = query.filter((q) => own.includes(q)).length
    best = Math.max(best, 1 + whole / query.length + query.length / own.length + (own[0]!.startsWith(query[0]!) ? 0.2 : 0))
  }
  // Between equals, the longer street is the one people mean.
  return best && best + Math.min(0.3, street.l.length / 200) + (street.h.length ? 0.1 : 0)
}

function ranked(streets: readonly Street[], text: string): { street: Street; score: number }[] {
  const query = words(text)
  if (!query.length) return []
  return streets.map((street) => ({ street, score: match(street, query) })).filter((s) => s.score > 0).sort((a, b) => b.score - a.score)
}

interface Segment { ax: number; az: number; bx: number; bz: number }
function* segments(s: Street): Generator<Segment> {
  for (const l of s.l) for (let i = 0; i + 3 < l.length; i += 2) yield { ax: l[i]!, az: l[i + 1]!, bx: l[i + 2]!, bz: l[i + 3]! }
}
const unit = (s: Segment): { x: number; z: number } => {
  const d = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1
  return { x: (s.bx - s.ax) / d, z: (s.bz - s.az) / d }
}
const closest = (s: Segment, x: number, z: number): { x: number; z: number } => {
  const l = (s.bx - s.ax) ** 2 + (s.bz - s.az) ** 2
  const t = l ? Math.max(0, Math.min(1, ((x - s.ax) * (s.bx - s.ax) + (z - s.az) * (s.bz - s.az)) / l)) : 0
  return { x: s.ax + (s.bx - s.ax) * t, z: s.az + (s.bz - s.az) * t }
}

/** The sidewalk corner where two streets meet, if they do. */
export function corner(a: Street, b: Street): { x: number; z: number } | null {
  let best: { x: number; z: number; u: { x: number; z: number }; v: { x: number; z: number } } | null = null
  let least = CORNER
  const others = [...segments(b)]
  for (const s of segments(a))
    for (const o of others) {
      if (Math.min(o.ax, o.bx) - CORNER > Math.max(s.ax, s.bx) || Math.max(o.ax, o.bx) + CORNER < Math.min(s.ax, s.bx)) continue
      if (Math.min(o.az, o.bz) - CORNER > Math.max(s.az, s.bz) || Math.max(o.az, o.bz) + CORNER < Math.min(s.az, s.bz)) continue
      const [u, v] = [unit(s), unit(o)]
      const cross = u.x * v.z - u.z * v.x
      if (Math.abs(cross) < 0.25) continue // side by side, or one goes on as the other
      const t = ((o.ax - s.ax) * v.z - (o.az - s.az) * v.x) / cross
      const x = s.ax + u.x * t
      const z = s.az + u.z * t
      const [p, q] = [closest(s, x, z), closest(o, x, z)]
      const d = Math.max(Math.hypot(p.x - x, p.z - z), Math.hypot(q.x - x, q.z - z))
      if (d < least) [least, best] = [d, { x, z, u, v }]
    }
  if (!best) return null
  // Out of both roadways: along each street by half the width of the other one.
  const { x, z, u, v } = best
  const sine = Math.abs(u.x * v.z - u.z * v.x)
  const [du, dv] = [(b.w / 2 + KERB) / sine, (a.w / 2 + KERB) / sine]
  return { x: x + u.x * du + v.x * dv, z: z + u.z * du + v.z * dv }
}

/** Somewhere typical on a street: beside the middle of its middle stretch. */
function halfway(s: Street): { x: number; z: number } | null {
  if (s.h.length) {
    const i = Math.floor(s.h.length / 6) * 3
    return { x: s.h[i + 1]!, z: s.h[i + 2]! }
  }
  const all = [...segments(s)]
  const m = all[all.length >> 1]
  if (!m) return null
  const u = unit(m)
  return { x: (m.ax + m.bx) / 2 - u.z * (s.w / 2 + KERB), z: (m.az + m.bz) / 2 + u.x * (s.w / 2 + KERB) }
}

/** Places for what has been typed so far, best first. */
export function findPlaces(streets: readonly Street[], typed: string, limit = 6): Place[] {
  // "Pellegrini 1500, Rosario" and a corner still being typed ("Pellegrini y").
  const text = typed.trim().replace(/,\s*rosario.*$/i, '').replace(/\s+(?:y|e|esq\.?|esquina)$/i, '')
  const found = new Map<string, Place>()
  const add = (label: string, at: { x: number; z: number } | null): void => {
    if (at && found.size < limit && !found.has(label)) found.set(label, { label, x: at.x, z: at.z })
  }
  const pair = /^(.+?)\s+(?:y|e|esq\.?|esquina)\s+(.+)$/i.exec(text)
  if (pair) {
    const [first, second] = [ranked(streets, pair[1]!).slice(0, 12), ranked(streets, pair[2]!).slice(0, 12)]
    const pairs = first.flatMap((a) => second.map((b) => ({ a: a.street, b: b.street, score: a.score + b.score }))).sort((p, q) => q.score - p.score)
    for (const { a, b } of pairs) {
      if (found.size >= limit) break
      if (a !== b) add(`${a.n} y ${b.n}`, corner(a, b))
    }
  }
  const numbered = /^(.*\D)\s*?\b(\d{1,5})$/.exec(text)
  if (numbered) {
    const number = Number(numbered[2])
    if (number > 0) for (const { street } of ranked(streets, numbered[1]!)) add(`${street.n} ${number}`, alongNumbers(street.h, number))
  }
  const plain = ranked(streets, text)
  // No such number: offer the street itself.
  for (const { street } of plain.length || found.size || !numbered ? plain : ranked(streets, numbered[1]!)) {
    if (found.size >= limit) break
    add(street.n, halfway(street))
  }
  return [...found.values()]
}
