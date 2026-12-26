import type { ChunkRoad } from './types'

type Vec = readonly [number, number]

/** Lateral directions of one polyline segment: a point `d` metres to its side is `vertex + direction * d`. */
export interface Segment {
  readonly a: Vec
  readonly b: Vec
  readonly len: number
  /** Unit normal, and the (longer) mitred directions that meet the neighbouring segments without a gap. */
  readonly n: Vec
  readonly na: Vec
  readonly nb: Vec
}

/** Bend too tight to mitre: the open wedge on its outer side (`side` = -1 or 1) is filled with a fan. */
export interface Wedge {
  readonly at: Vec
  readonly side: number
  readonly from: number
  readonly to: number
}

export interface Ribbon {
  readonly segments: readonly Segment[]
  readonly wedges: readonly Wedge[]
  /** Discs that close the joint with roads of another width, or where several roads end together. */
  readonly caps: readonly { readonly at: Vec; readonly r: number }[]
}

interface End {
  readonly road: ChunkRoad
  /** Direction of travel leaving the shared point, and length of that first segment. */
  readonly away: Vec
  readonly len: number
}

export type Ends = ReadonlyMap<string, readonly End[]>

const key = (p: Vec): string => Math.round(p[0] * 20) + ',' + Math.round(p[1] * 20)

function vertices(road: ChunkRoad): Vec[] {
  const out: Vec[] = []
  for (let i = 0; i + 1 < road.points.length; i += 2) {
    const p: Vec = [road.points[i]!, road.points[i + 1]!]
    const last = out.at(-1)
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.01) out.push(p)
  }
  return out
}

/** Which roads end at each point. OSM splits one street into many ways, and they must join like a single one. */
export function roadEnds(roads: readonly ChunkRoad[]): Ends {
  const ends = new Map<string, End[]>()
  const seen = new Set<string>()
  for (const road of roads) {
    if (road.kind === 'footway' || seen.has(road.id)) continue
    seen.add(road.id)
    const pts = vertices(road)
    if (pts.length < 2) continue
    for (const [p, q] of [[pts[0]!, pts[1]!], [pts.at(-1)!, pts.at(-2)!]] as const) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1])
      const end = { road, away: [(q[0] - p[0]) / len, (q[1] - p[1]) / len] as const, len }
      const list = ends.get(key(p))
      if (list) list.push(end)
      else ends.set(key(p), [end])
    }
  }
  return ends
}

interface Joint {
  readonly mitre?: Vec
  readonly wedge?: Wedge
}

/** Joint between two consecutive directions of travel; `reach` is the farthest lateral offset drawn. */
function join(at: Vec, d1: Vec, d2: Vec, shortest: number, reach: number): Joint {
  const n1: Vec = [-d1[1], d1[0]]
  const n2: Vec = [-d2[1], d2[0]]
  const cos = d1[0] * d2[0] + d1[1] * d2[1]
  const turn = d2[0] * n1[0] + d2[1] * n1[1]
  // tan of half the turn: how far the mitre slides along the segments per metre of offset.
  const slide = Math.abs(turn) / (1 + cos)
  if (cos > -0.2 && slide * reach < shortest * 0.95) return { mitre: [(n1[0] + n2[0]) / (1 + cos), (n1[1] + n2[1]) / (1 + cos)] }
  if (cos < -0.98) return {}
  const side = turn > 0 ? -1 : 1
  const from = Math.atan2(n1[1] * side, n1[0] * side)
  let to = Math.atan2(n2[1] * side, n2[0] * side)
  while (to - from > Math.PI) to -= Math.PI * 2
  while (to - from < -Math.PI) to += Math.PI * 2
  return { wedge: { at, side, from, to } }
}

export function ribbon(road: ChunkRoad, reach: number, ends?: Ends): Ribbon {
  const pts = vertices(road)
  const wedges: Wedge[] = []
  const caps: { at: Vec; r: number }[] = []
  if (pts.length < 2) return { segments: [], wedges, caps }
  const dirs = pts.slice(1).map((q, i): [number, number, number] => {
    const p = pts[i]!
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [(q[0] - p[0]) / len, (q[1] - p[1]) / len, len]
  })
  const mitres = pts.map((p, i): Vec | undefined => {
    let before: readonly [number, number, number] | undefined = dirs[i - 1]
    let after: readonly [number, number, number] | undefined = dirs[i]
    if (!before || !after) {
      const others = (ends?.get(key(p)) ?? []).filter((e) => e.road.id !== road.id)
      const next = others[0]
      if (!next) return undefined
      if (others.length > 1 || next.road.width !== road.width || next.road.kind !== road.kind) {
        caps.push({ at: p, r: Math.min(road.width, Math.max(...others.map((e) => e.road.width))) / 2 })
        return undefined
      }
      if (before) after = [next.away[0], next.away[1], next.len]
      else before = [-next.away[0], -next.away[1], next.len]
    }
    const joint = join(p, [before![0], before![1]], [after![0], after![1]], Math.min(before![2], after![2]), reach)
    if (joint.wedge) wedges.push(joint.wedge)
    return joint.mitre
  })
  const segments = dirs.map(([dx, dz, len], i): Segment => {
    const n: Vec = [-dz, dx]
    return { a: pts[i]!, b: pts[i + 1]!, len, n, na: mitres[i] ?? n, nb: mitres[i + 1] ?? n }
  })
  return { segments, wedges, caps }
}
