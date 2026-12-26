import type { ChunkRoad } from './types'

export interface Span {
  readonly x0: number
  readonly z0: number
  readonly x1: number
  readonly z1: number
}
export interface Crossing extends Span {
  /** Marked with a zebra: the path meets a real street roughly at a right angle. */
  readonly zebra: boolean
}

interface Strip {
  readonly x: number
  readonly z: number
  readonly ux: number
  readonly uz: number
  readonly len: number
  readonly half: number
  readonly street: boolean
}

const MAX_ZEBRA = 26

function strips(roads: readonly ChunkRoad[]): Strip[] {
  const out: Strip[] = []
  for (const r of roads) {
    if (r.kind === 'footway') continue
    const p = r.points
    for (let i = 2; i + 1 < p.length; i += 2) {
      const [x, z, a, b] = [p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!]
      const len = Math.hypot(a - x, b - z)
      if (len > 0.01) out.push({ x, z, ux: (a - x) / len, uz: (b - z) / len, len, half: r.width / 2, street: r.kind !== 'service' && !r.motorway })
    }
  }
  return out
}

interface Disc {
  readonly x: number
  readonly z: number
  readonly r: number
  readonly street: boolean
}

/** Bends and joints: the outer side of a bend is paved, but no straight strip covers it. */
function joints(roads: readonly ChunkRoad[]): Disc[] {
  const out: Disc[] = []
  const ends = new Map<string, Disc>()
  const seen = new Set<string>()
  for (const r of roads) {
    if (r.kind === 'footway' || seen.has(r.id)) continue
    seen.add(r.id)
    const p = r.points
    for (let i = 0; i + 1 < p.length; i += 2) {
      const disc = { x: p[i]!, z: p[i + 1]!, r: r.width / 2, street: r.kind !== 'service' && !r.motorway }
      if (i > 0 && i + 3 < p.length) {
        out.push(disc)
        continue
      }
      // The free end of a street is square, so it only counts where another one continues.
      const key = Math.round(disc.x * 20) + ',' + Math.round(disc.z * 20)
      const other = ends.get(key)
      if (other) out.push(other.r < disc.r ? other : disc)
      else ends.set(key, disc)
    }
  }
  return out
}

function insideDisc(s: Disc, x: number, z: number, dx: number, dz: number): [number, number] | null {
  const [ox, oz, a] = [x - s.x, z - s.z, dx * dx + dz * dz]
  const b = (ox * dx + oz * dz) / a
  const root = b * b - (ox * ox + oz * oz - s.r * s.r) / a
  if (root <= 0) return null
  const [from, to] = [Math.max(0, -b - Math.sqrt(root)), Math.min(1, -b + Math.sqrt(root))]
  return to > from ? [from, to] : null
}

/** Parameter range of the segment p + t d (t in 0..1) that lies inside a strip, or null. */
function inside(s: Strip, x: number, z: number, dx: number, dz: number): [number, number] | null {
  let [from, to] = [0, 1]
  const along = (x - s.x) * s.ux + (z - s.z) * s.uz
  const across = (z - s.z) * s.ux - (x - s.x) * s.uz
  for (const [start, step, low, high] of [[along, dx * s.ux + dz * s.uz, 0, s.len], [across, dz * s.ux - dx * s.uz, -s.half, s.half]] as const) {
    if (Math.abs(step) < 1e-9) {
      if (start < low || start > high) return null
      continue
    }
    const [a, b] = [(low - start) / step, (high - start) / step]
    from = Math.max(from, Math.min(a, b))
    to = Math.min(to, Math.max(a, b))
  }
  return to > from ? [from, to] : null
}

/**
 * Splits footpaths at the carriageways they cross. A path surface laid over asphalt a few centimetres apart fights it
 * for depth and leaves stray spikes, so the path stops at the kerb and the crossing is painted instead.
 */
export function splitFootways(roads: readonly ChunkRoad[], carriageways: readonly ChunkRoad[]): { paths: ChunkRoad[]; crossings: Crossing[] } {
  const all = strips(carriageways)
  const discs = joints(carriageways)
  const paths: ChunkRoad[] = []
  const crossings: Crossing[] = []
  for (const road of roads) {
    if (road.kind !== 'footway') continue
    const p = road.points
    let run: number[] = []
    // OSM puts a vertex in the middle of a crossing, so one crossing may span several segments.
    let open: { x0: number; z0: number; walked: number; zebra: boolean } | null = null
    const flush = () => {
      if (run.length >= 4) paths.push({ ...road, points: run })
      run = []
    }
    for (let i = 2; i + 1 < p.length; i += 2) {
      const [x, z, a, b] = [p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!]
      const [dx, dz] = [a - x, b - z]
      const len = Math.hypot(dx, dz)
      if (len < 0.01) continue
      const cuts: { from: number; to: number; zebra: boolean }[] = []
      for (const s of all) {
        const hit = inside(s, x, z, dx, dz)
        if (hit) cuts.push({ from: hit[0], to: hit[1], zebra: s.street && Math.abs(dx * s.uz - dz * s.ux) / len > 0.75 })
      }
      for (const s of discs) {
        const hit = insideDisc(s, x, z, dx, dz)
        if (hit) cuts.push({ from: hit[0], to: hit[1], zebra: s.street })
      }
      cuts.sort((m, n) => m.from - n.from)
      let at = 0
      const merged: typeof cuts = []
      for (const c of cuts) {
        const last = merged.at(-1)
        if (last && c.from <= last.to + 0.3 / len) {
          last.to = Math.max(last.to, c.to)
          last.zebra &&= c.zebra
        } else merged.push({ ...c })
      }
      const point = (t: number): [number, number] => [x + dx * t, z + dz * t]
      for (const c of merged) {
        if (c.from > at) {
          if (!run.length) run.push(...point(at))
          run.push(...point(c.from))
        }
        flush()
        at = c.to
        const [x0, z0] = point(c.from)
        const [x1, z1] = point(c.to)
        const walked = (c.to - c.from) * len
        if (open && c.from < 1e-6) {
          open.walked += walked
          open.zebra &&= c.zebra
        } else open = { x0, z0, walked, zebra: c.zebra && c.from > 0 }
        if (c.to > 1 - 1e-6) continue
        const width = Math.hypot(x1 - open.x0, z1 - open.z0)
        // Only straight, kerb-to-kerb crossings of a plausible width get paint.
        crossings.push({ x0: open.x0, z0: open.z0, x1, z1, zebra: open.zebra && width > 3 && width < MAX_ZEBRA && width > open.walked * 0.97 })
        open = null
      }
      if (at < 1) {
        if (!run.length) run.push(...point(at))
        run.push(a, b)
      }
    }
    flush()
  }
  return { paths, crossings }
}
