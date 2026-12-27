import type { ChunkRoad } from '../realWorld/types'
import type { Path } from './pathFollow'

/**
 * The streets as a network: the roads of the map are cut at every crossing, and traffic drives from piece to piece
 * instead of up and down a single one. Everything here is pure; VehicleFleet.tsx feeds it the loaded sectors.
 */
export interface Street {
  /** Road of the map and where along it this piece begins. */
  readonly id: string
  readonly from: number
  readonly to: number
  readonly xs: readonly number[]
  readonly zs: readonly number[]
  /** Height over the ground, on bridges and ramps. */
  readonly ys: readonly number[] | null
  readonly cum: readonly number[]
  readonly length: number
  readonly width: number
  readonly rank: number
  /** Direction of the traffic: 0 both ways, 1 as drawn, -1 against it. */
  oneWay: 0 | 1 | -1
}

export interface Exit {
  readonly street: Street
  /** 1 along the street as drawn, -1 back. */
  readonly dir: 1 | -1
}

export interface RoadGraph {
  readonly streets: readonly Street[]
  /** Streets leaving each crossing. */
  readonly exits: readonly (readonly Exit[])[]
  readonly byId: ReadonlyMap<string, Street>
}

const RANK: Partial<Record<ChunkRoad['kind'], number>> = { primary: 3, secondary: 2, residential: 1 }

export const wrap = (a: number): number => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2))

/** Sideways place of a lane in a street of that width, to the right of its middle. */
export const laneOf = (width: number): number => Math.max(0, Math.min(width / 4, width / 2 - 1.12, 2.4))
const laneIn = (s: Street): number => (s.oneWay ? Math.min(1.7, laneOf(s.width)) : laneOf(s.width))

/** Middle of the street at `d` metres of travel in direction `dir`, with the heading smoothed over the bends. */
export function middle(s: Street, dir: 1 | -1, d: number): { x: number; z: number; y: number; yaw: number } {
  const at = (t: number): [number, number, number] => {
    const c = Math.min(s.length, Math.max(0, dir === 1 ? t : s.length - t))
    let i = 1
    while (i < s.cum.length - 1 && s.cum[i]! < c) i++
    const span = s.cum[i]! - s.cum[i - 1]!
    const k = span > 0 ? (c - s.cum[i - 1]!) / span : 0
    return [s.xs[i - 1]! + (s.xs[i]! - s.xs[i - 1]!) * k, s.zs[i - 1]! + (s.zs[i]! - s.zs[i - 1]!) * k, s.ys ? s.ys[i - 1]! + (s.ys[i]! - s.ys[i - 1]!) * k : 0]
  }
  const [x, z, y] = at(d)
  const [ax, az] = at(d - 2.5)
  const [bx, bz] = at(d + 2.5)
  return { x, z, y, yaw: Math.atan2(bx - ax, bz - az) }
}

/** The same, in the lane to the right of the middle. */
export function inLane(s: Street, dir: 1 | -1, d: number, lane = laneIn(s)): { x: number; z: number; y: number; yaw: number } {
  const m = middle(s, dir, d)
  return { x: m.x - Math.cos(m.yaw) * lane, z: m.z + Math.sin(m.yaw) * lane, y: m.y, yaw: m.yaw }
}

export function buildGraph(roads: Iterable<ChunkRoad>): RoadGraph {
  const unique = new Map<string, ChunkRoad>()
  for (const r of roads) if (RANK[r.kind] && r.points.length >= 4) unique.set(r.id, r)
  const key = (x: number, z: number): string => `${Math.round(x * 10)},${Math.round(z * 10)}`
  const uses = new Map<string, number>()
  for (const r of unique.values()) {
    for (let i = 0; i + 1 < r.points.length; i += 2) {
      const k = key(r.points[i]!, r.points[i + 1]!)
      const end = i === 0 || i + 3 >= r.points.length
      uses.set(k, (uses.get(k) ?? 0) + (end ? 2 : 1))
    }
  }
  const nodes = new Map<string, number>()
  const exits: Exit[][] = []
  const node = (k: string): number => {
    let n = nodes.get(k)
    if (n === undefined) {
      nodes.set(k, (n = exits.length))
      exits.push([])
    }
    return n
  }
  const streets: Street[] = []
  for (const r of unique.values()) {
    const loop = key(r.points[0]!, r.points[1]!) === key(r.points.at(-2)!, r.points.at(-1)!)
    let xs = [r.points[0]!]
    let zs = [r.points[1]!]
    let ys = [r.heights?.[0] ?? 0]
    let cum = [0]
    let begin = 0
    for (let i = 2; i + 1 < r.points.length; i += 2) {
      const [x, z] = [r.points[i]!, r.points[i + 1]!]
      const step = Math.hypot(x - xs.at(-1)!, z - zs.at(-1)!)
      if (step > 0.01) {
        xs.push(x)
        zs.push(z)
        ys.push(r.heights?.[i / 2] ?? 0)
        cum.push(cum.at(-1)! + step)
      }
      const k = key(x, z)
      if ((uses.get(k) ?? 0) < 2 || xs.length < 2) continue
      // Roundabouts are drawn the way they turn.
      const s: Street = { id: `${r.id}:${begin}`, from: node(key(xs[0]!, zs[0]!)), to: node(k), xs, zs, ys: r.heights ? ys : null, cum, length: cum.at(-1)!, width: r.width, rank: RANK[r.kind]!, oneWay: r.forward || (loop && r.points.length > 10) ? 1 : 0 }
      streets.push(s)
      ;[xs, zs, ys, cum] = [[x], [z], [r.heights?.[i / 2] ?? 0], [0]]
      begin = i
    }
  }
  markCarriageways(streets)
  followCarriageways(streets, exits.length)
  for (const s of streets) {
    if (s.oneWay !== -1) exits[s.from]!.push({ street: s, dir: 1 })
    if (s.oneWay !== 1) exits[s.to]!.push({ street: s, dir: -1 })
  }
  return { streets, exits, byId: new Map(streets.map((s) => [s.id, s])) }
}

/**
 * The map does not say which streets are one way, but the two halves of an avenue are drawn apart: when a wide street
 * has a parallel twin close by, traffic goes the way that keeps the twin on its left.
 */
function markCarriageways(streets: readonly Street[]): void {
  const wide = streets.filter((s) => s.rank >= 2 && s.length > 12)
  for (const s of wide) {
    if (s.oneWay) continue
    let votes = 0
    const samples = [0.25, 0.5, 0.75]
    for (const k of samples) {
      const m = middle(s, 1, s.length * k)
      let best = 24
      let side = 0
      for (const o of wide) {
        if (o === s || o.rank !== s.rank) continue
        for (let i = 1; i < o.xs.length; i++) {
          const [ax, az] = [o.xs[i - 1]!, o.zs[i - 1]!]
          const [dx, dz] = [o.xs[i]! - ax, o.zs[i]! - az]
          const l2 = dx * dx + dz * dz
          if (!l2) continue
          const t = ((m.x - ax) * dx + (m.z - az) * dz) / l2
          if (t < 0 || t > 1) continue
          const [px, pz] = [ax + dx * t - m.x, az + dz * t - m.z]
          const d = Math.hypot(px, pz)
          if (d < 4.5 || d >= best || Math.abs(Math.sin(Math.atan2(dx, dz) - m.yaw)) > 0.3) continue
          best = d
          side = Math.sign(px * Math.cos(m.yaw) - pz * Math.sin(m.yaw))
        }
      }
      votes += side
    }
    if (Math.abs(votes) >= 2) s.oneWay = votes > 0 ? 1 : -1
  }
}

/** Short pieces between two crossings of an avenue run the way of the piece they continue. */
function followCarriageways(streets: readonly Street[], nodes: number): void {
  const at: Exit[][] = Array.from({ length: nodes }, () => [])
  for (const s of streets) {
    if (s.rank < 2) continue
    at[s.from]!.push({ street: s, dir: 1 })
    at[s.to]!.push({ street: s, dir: -1 })
  }
  for (let round = 0; round < 3; round++) {
    for (const s of streets) {
      if (s.oneWay || s.rank < 2 || s.length > 40) continue
      let votes = 0
      for (const dir of [1, -1] as const) {
        // `o` leaves the far end of `s` travelled in `dir`.
        for (const o of at[dir === 1 ? s.to : s.from]!) {
          if (o.street === s || !o.street.oneWay || o.street.rank !== s.rank) continue
          if (Math.abs(turnInto({ street: s, dir }, o)) < 0.5) votes += o.street.oneWay === o.dir ? dir : -dir
        }
      }
      if (votes) s.oneWay = votes > 0 ? 1 : -1
    }
  }
}

/** A drive through the network. It is a path that grows ahead of the car and is forgotten behind it. */
export interface Trip extends Path {
  /** The network it was drawn from; `extendTrip` moves it to a newer one (more sectors loaded) as soon as they agree. */
  graph: RoadGraph
  readonly xs: number[]
  readonly zs: number[]
  readonly ys: number[]
  readonly cum: number[]
  length: number
  /** The street the path has got to, and from where on it is not drawn yet. */
  at: Exit
  drawn: number
  /** Nowhere left to go: the path stops at its end. */
  ended: boolean
}

const push = (t: Trip, x: number, z: number, y: number): void => {
  const n = t.xs.length
  const step = n ? Math.hypot(x - t.xs[n - 1]!, z - t.zs[n - 1]!) : 0
  if (n && step < 0.05) return
  t.xs.push(x)
  t.zs.push(z)
  t.ys.push(y)
  t.cum.push(n ? t.cum[n - 1]! + step : 0)
  t.length = t.cum.at(-1)!
}

const drawStreet = (t: Trip, until: number): void => {
  const { street, dir } = t.at
  for (let d = t.drawn; d < until; d += 2.5) {
    const p = inLane(street, dir, d)
    push(t, p.x, p.z, p.y)
  }
  const p = inLane(street, dir, until)
  push(t, p.x, p.z, p.y)
  t.drawn = until
}

export function startTrip(graph: RoadGraph, at: Exit, distance: number): Trip {
  const t: Trip = { graph, xs: [], zs: [], ys: [], cum: [], length: 0, at, drawn: Math.min(distance, at.street.length * 0.9), ended: false }
  const p = inLane(at.street, at.dir, t.drawn)
  push(t, p.x, p.z, p.y)
  return t
}

/** Turn (rad, 0 straight on) from one street into another. */
export function turnInto(from: Exit, to: Exit): number {
  return wrap(middle(to.street, to.dir, Math.min(6, to.street.length / 2)).yaw - middle(from.street, from.dir, from.street.length - Math.min(6, from.street.length / 2)).yaw)
}

/** Turns sharper than this (rad) are only taken when there is no other way on. */
const SHARP = 2.1

/**
 * Where to go at the next crossing: mostly straight on and along the bigger streets, never back. `cameFrom` is the
 * heading some way before: two corners in a row (through the gap of an avenue) must not add up to a U-turn either.
 */
export function chooseExit(g: RoadGraph, from: Exit, roll: number, goal?: { x: number; z: number }, cameFrom?: number): Exit | null {
  const end = from.dir === 1 ? from.street.to : from.street.from
  const options: { exit: Exit; weight: number }[] = []
  for (const exit of g.exits[end] ?? []) {
    if (exit.street === from.street) continue
    const turn = Math.abs(turnInto(from, exit))
    if (turn > 2.45) continue
    const beyond = exit.dir === 1 ? exit.street.to : exit.street.from
    // A short piece only counts as a way on if it does not just lead back (the gap between the halves of an avenue).
    const before = middle(from.street, from.dir, Math.max(0, from.street.length - 14)).yaw
    const onwards = (g.exits[beyond] ?? []).some(
      (e) => e.street !== exit.street && (exit.street.length > 30 || Math.abs(wrap(middle(e.street, e.dir, Math.min(8, e.street.length)).yaw - before)) < SHARP),
    )
    let weight = (turn < 0.5 ? 5 : turn < 1.9 ? 1.4 : 0.15) * exit.street.rank * (onwards ? 1 : 0.001)
    if (goal) {
      const p = middle(exit.street, exit.dir, exit.street.length)
      weight = onwards ? 1 / (1 + Math.hypot(p.x - goal.x, p.z - goal.z)) ** 6 : 0
    }
    const back = cameFrom === undefined ? 0 : Math.abs(wrap(middle(exit.street, exit.dir, Math.min(8, exit.street.length)).yaw - cameFrom))
    if (turn > SHARP || back > SHARP) weight *= 1e-6
    options.push({ exit, weight })
  }
  let left = roll * options.reduce((sum, o) => sum + o.weight, 0)
  for (const o of options) if ((left -= o.weight) <= 0) return o.exit
  return options.at(-1)?.exit ?? null
}

/** How far from the crossing the turn begins or ends in a street, given how wide the others are and how sharp it is. */
const setback = (g: RoadGraph, node: number, s: Street, turn: number): number => {
  const others = Math.max(0, ...g.exits[node]!.filter((e) => e.street !== s).map((e) => e.street.width))
  return Math.min(s.length * 0.45, turn < 0.35 ? 3 : others / 2 + 2.2)
}

/** Heading of a trip `back` metres before the last street it has got to begins. */
function headingBefore(t: Trip, back: number): number | undefined {
  const { street } = t.at
  // On a long street what came before does not matter.
  if (street.length > back || t.cum.length < 2) return undefined
  const d = t.length - back + (street.length - t.drawn)
  let i = t.cum.length - 1
  while (i > 1 && t.cum[i - 1]! > d) i--
  return Math.atan2(t.xs[i]! - t.xs[i - 1]!, t.zs[i]! - t.zs[i - 1]!)
}

/** Draws the path until it reaches `until` metres, crossing by crossing. */
export function extendTrip(latest: RoadGraph, t: Trip, until: number, roll: () => number = Math.random, goal?: { x: number; z: number }): void {
  while (!t.ended && t.length < until) {
    if (t.graph !== latest) {
      const same = latest.byId.get(t.at.street.id)
      if (same && same.oneWay === t.at.street.oneWay && Math.abs(same.length - t.at.street.length) < 0.01) {
        t.graph = latest
        t.at = { street: same, dir: t.at.dir }
      }
    }
    const g = t.graph
    const { street, dir } = t.at
    const next = chooseExit(g, t.at, roll(), goal, headingBefore(t, 28))
    if (!next) {
      drawStreet(t, Math.max(t.drawn, street.length - 6))
      t.ended = true
      return
    }
    const node = dir === 1 ? street.to : street.from
    const turn = Math.abs(turnInto(t.at, next))
    drawStreet(t, Math.max(t.drawn, street.length - setback(g, node, street, turn)))
    const a = inLane(street, dir, t.drawn)
    const from = setback(g, node, next.street, turn)
    const b = inLane(next.street, next.dir, from)
    // A curve that leaves along one lane and arrives along the other.
    const reach = Math.hypot(b.x - a.x, b.z - a.z) * (0.33 + 0.06 * Math.min(1, turn))
    const [cx, cz] = [a.x + Math.sin(a.yaw) * reach, a.z + Math.cos(a.yaw) * reach]
    const [dx, dz] = [b.x - Math.sin(b.yaw) * reach, b.z - Math.cos(b.yaw) * reach]
    for (let i = 1; i <= 8; i++) {
      const k = i / 8
      const q = 1 - k
      push(t, q * q * q * a.x + 3 * q * q * k * cx + 3 * q * k * k * dx + k * k * k * b.x, q * q * q * a.z + 3 * q * q * k * cz + 3 * q * k * k * dz + k * k * k * b.z, a.y + (b.y - a.y) * k)
    }
    t.at = next
    t.drawn = from
  }
}

/** Drops what is more than `keep` metres behind. */
export function forget(t: Trip, travelled: number, keep = 25): void {
  let n = 0
  while (n + 2 < t.cum.length && t.cum[n + 1]! < travelled - keep) n++
  if (n < 12) return
  t.xs.splice(0, n)
  t.zs.splice(0, n)
  t.ys.splice(0, n)
  t.cum.splice(0, n)
}

/** Every place on the streets at about `spacing` metres, to pick from when a car is needed. */
export function* placesOn(g: RoadGraph, x: number, z: number, min: number, max: number): Generator<{ exit: Exit; distance: number; x: number; z: number; y: number; yaw: number }> {
  for (const street of g.streets) {
    if (street.length < 14) continue
    for (let d = 7; d < street.length - 6; d += 14) {
      const m = middle(street, 1, d)
      const r = Math.hypot(m.x - x, m.z - z)
      if (r < min || r > max) continue
      for (const dir of [1, -1] as const) {
        if (street.oneWay === -dir) continue
        const distance = dir === 1 ? d : street.length - d
        yield { exit: { street, dir }, distance, ...inLane(street, dir, distance) }
      }
    }
  }
}
