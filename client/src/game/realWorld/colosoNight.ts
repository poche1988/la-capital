import { lengthOf, planOf, RINGS, UPPERS } from './coloso'
import type { MeshBuffers, P3 } from './stadiumKit'

/**
 * Red wall washers on the outer faces of the stands at night. Their light is worked out once and kept as a mesh of its
 * own, laid over the lit faces and added to them: no extra lights for the renderer, on every quality.
 */
export interface Washer {
  readonly at: P3
  readonly power: number
}

/** Ground frame. At the foot of every outer wall, plus a row on the galleries for the undersides of the upper tiers. */
export function washers(): Washer[] {
  const out: Washer[] = []
  for (const ring of RINGS) {
    const plan = planOf(ring.stations)
    const count = Math.round(plan.length / 6)
    for (let k = 0; k < count; k++) {
      const u = (k + 0.5) / count
      const [a, b] = [plan.at(u, 0), plan.at(u, 1)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      out.push({ at: [b[0] + ((b[0] - a[0]) / l) * 1.7, 0.3, b[1] + ((b[1] - a[1]) / l) * 1.7], power: 1 })
    }
  }
  for (const t of UPPERS) {
    const [length, rear] = [lengthOf(t), t.columns[1]]
    const count = Math.round(length / 6.8)
    const p = (a: number, b: number, y: number): P3 => [t.origin[0] + t.along[0] * a + t.out[0] * b, y, t.origin[1] + t.along[1] * a + t.out[1] * b]
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5) * length) / count
      out.push({ at: p(a, rear + (t.key === 'maxi' ? 3 : 1.8), 0.3), power: 1.2 }, { at: p(a, rear + 0.5, t.y0 + 1.2), power: 1.5 })
    }
  }
  // Street front of the Maxi Rodríguez tier.
  for (let n = 18; n > -24; n -= 6.4) out.push({ at: [84, 0.3, n], power: 1.3 })
  return out
}

const REACH = 15
const LONGEST = 3.4

/** Triangles of `frame` lit by the washers, with the reflected red as vertex colour. World space in and out. */
export function redWash(frame: MeshBuffers, lights: readonly Washer[], ground: number): MeshBuffers {
  const [position, normal, color]: [number[], number[], number[]] = [[], [], []]
  const cells = new Map<string, Washer[]>()
  const key = (x: number, z: number): string => Math.floor(x / REACH) + ',' + Math.floor(z / REACH)
  for (const l of lights)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const k = key(l.at[0] + i * REACH, l.at[2] + j * REACH)
      cells.set(k, [...(cells.get(k) ?? []), l])
    }
  const lit = (x: number, y: number, z: number, n: P3, near: readonly Washer[]): number => {
    let sum = 0
    for (const { at, power } of near) {
      const [dx, dy, dz] = [at[0] - x, at[1] - y, at[2] - z]
      const d = Math.hypot(dx, dy, dz)
      if (d > REACH) continue
      const facing = (dx * n[0] + dy * n[1] + dz * n[2]) / (d || 1)
      if (facing > 0) sum += (power * Math.sqrt(facing) * (1 - d / REACH) ** 2) / (0.35 + d * 0.12)
    }
    return Math.min(1.3, sum)
  }
  const emit = (t: readonly [P3, P3, P3], n: P3, tone: number, near: readonly Washer[], depth: number): void => {
    const edge = (i: 0 | 1 | 2): number => {
      const [a, b] = [t[i], t[((i + 1) % 3) as 0 | 1 | 2]]
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    }
    const edges = [edge(0), edge(1), edge(2)]
    const longest = edges.indexOf(Math.max(...edges)) as 0 | 1 | 2
    if (edges[longest]! > LONGEST && depth < 7) {
      const [a, b, c] = [t[longest], t[((longest + 1) % 3) as 0 | 1 | 2], t[((longest + 2) % 3) as 0 | 1 | 2]]
      const m: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
      emit([a, m, c], n, tone, near, depth + 1)
      emit([m, b, c], n, tone, near, depth + 1)
      return
    }
    const levels = t.map((p) => lit(p[0], p[1], p[2], n, near) * tone)
    if (Math.max(...levels) < 0.012) return
    t.forEach((p, i) => {
      position.push(...p)
      normal.push(...n)
      color.push(levels[i]!, levels[i]! * 0.012, levels[i]! * 0.016)
    })
  }
  const { position: P, normal: N, color: C } = frame
  for (let i = 0; i < P.length; i += 9) {
    // Floors look up and are lit from below their edge at most: only walls, beams and undersides take the light.
    if (N[i + 1]! > 0.6) continue
    const near = cells.get(key((P[i]! + P[i + 3]! + P[i + 6]!) / 3, (P[i + 2]! + P[i + 5]! + P[i + 8]!) / 3))
    if (!near) continue
    const v = (k: number): P3 => [P[i + k]!, P[i + k + 1]!, P[i + k + 2]!]
    // Red light on red, white or black paint: what counts is how much red the paint gives back; black keeps a sheen.
    emit([v(0), v(3), v(6)], [N[i]!, N[i + 1]!, N[i + 2]!], 0.07 + C[i]! * 0.42, near, 0)
  }
  // Pools on the ground around the fixtures at street level.
  for (const { at, power } of lights) {
    if (at[1] - ground > 1) continue
    for (let k = 0; k < 14; k++) {
      const [s, t] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2]
      const y = ground + 0.075
      position.push(at[0], y, at[2], at[0] + Math.cos(t) * 5, y, at[2] + Math.sin(t) * 5, at[0] + Math.cos(s) * 5, y, at[2] + Math.sin(s) * 5)
      for (let i = 0; i < 3; i++) normal.push(0, 1, 0)
      color.push(0.3 * power, 0.008, 0.012, 0, 0, 0, 0, 0, 0)
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), color: new Float32Array(color), uv: new Float32Array(0) }
}
