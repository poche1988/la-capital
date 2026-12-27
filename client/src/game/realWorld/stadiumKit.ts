import type { StadiumInfo } from './types'

/**
 * Building blocks shared by the modelled stadiums (gigante.ts, coloso.ts, colosoClub.ts). Pure: no renderer, no DOM.
 *
 * Ground frame: e and n are metres along the pitch's own axes (east and north on both grounds, within two degrees),
 * y is up, and the origin is the centre of the pitch.
 */
export type P2 = readonly [number, number]
export type P3 = readonly [number, number, number]

/** Smooth curve through the surveyed points, sampled by distance along it. */
export function curve(points: readonly P2[]): { at(u: number): P2; length: number } {
  const p = (i: number): P2 => points[Math.max(0, Math.min(points.length - 1, i))]!
  const fine: P2[] = []
  for (let i = 0; i + 1 < points.length; i++)
    for (let k = 0; k < 12; k++) {
      const t = k / 12
      const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
      // Hermite with chord-limited tangents: no overshoot where short and long stretches meet.
      const chord = Math.hypot(c[0] - b[0], c[1] - b[1])
      const tangent = (from: P2, to: P2): P2 => {
        const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
        return [((to[0] - from[0]) / l) * chord, ((to[1] - from[1]) / l) * chord]
      }
      const [m0, m1] = [tangent(a, c), tangent(b, d)]
      const [h00, h10, h01, h11] = [2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, -2 * t ** 3 + 3 * t * t, t ** 3 - t * t]
      fine.push([h00 * b[0] + h10 * m0[0] + h01 * c[0] + h11 * m1[0], h00 * b[1] + h10 * m0[1] + h01 * c[1] + h11 * m1[1]])
    }
  fine.push(p(points.length - 1))
  const along = [0]
  for (let i = 1; i < fine.length; i++) along.push(along[i - 1]! + Math.hypot(fine[i]![0] - fine[i - 1]![0], fine[i]![1] - fine[i - 1]![1]))
  const length = along[along.length - 1]!
  return {
    length,
    at(u) {
      const s = Math.max(0, Math.min(1, u)) * length
      let i = 1
      while (i < along.length - 1 && along[i]! < s) i++
      const t = (s - along[i - 1]!) / (along[i]! - along[i - 1]! || 1)
      return [fine[i - 1]![0] + (fine[i]![0] - fine[i - 1]![0]) * t, fine[i - 1]![1] + (fine[i]![1] - fine[i - 1]![1]) * t]
    },
  }
}

export interface MeshBuffers {
  readonly position: Float32Array
  readonly normal: Float32Array
  readonly color: Float32Array
  readonly uv: Float32Array
}
export interface SeatSpot {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw: number
  readonly color: string
}
export interface Part {
  readonly position: P3
  /** Heading of the part's local +z, and its size. */
  readonly yaw: number
  readonly scale: P3
  readonly color: string
}

export function stadiumFrame(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>) {
  const p = info.pitch
  let [cx, cz, nx, nz] = [info.x, info.z, 0, -1]
  if (p && p.length >= 8) {
    cx = (p[0]! + p[2]! + p[4]! + p[6]!) / 4
    cz = (p[1]! + p[3]! + p[5]! + p[7]!) / 4
    ;[nx, nz] = [p[0]! + p[2]! - p[4]! - p[6]!, p[1]! + p[3]! - p[5]! - p[7]!]
    const l = Math.hypot(nx, nz)
    ;[nx, nz] = [nx / l, nz / l]
  }
  // East is north turned right.
  const [ex, ez] = [-nz, nx]
  return {
    toWorld: (e: number, y: number, n: number): P3 => [cx + e * ex + n * nx, y, cz + e * ez + n * nz],
    toLocal: (x: number, z: number): P2 => [(x - cx) * ex + (z - cz) * ez, (x - cx) * nx + (z - cz) * nz],
    heading: (e: number, n: number): number => Math.atan2(e * ex + n * nx, e * ez + n * nz),
  }
}

/** Markings the generic pitch lacks: circle, arcs, spots, goal areas and corners, as straight strokes [e0, n0, e1, n1]. */
export function pitchMarks(length: number, width: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  const arc = (e: number, n: number, r: number, from: number, to: number, count: number): void => {
    const p = (k: number): P2 => {
      const a = from + ((to - from) * k) / count
      return [e + Math.cos(a) * r, n + Math.sin(a) * r]
    }
    for (let k = 0; k < count; k++) out.push([...p(k), ...p(k + 1)])
  }
  const [hl, hw] = [length / 2, width / 2]
  arc(0, 0, 9.15, 0, Math.PI * 2, 48)
  out.push([-0.15, 0, 0.15, 0])
  for (const s of [-1, 1]) {
    // The arc of the penalty area is the part of the circle around the spot that leaves the area.
    const half = Math.acos((16.5 - 11) / 9.15)
    arc(0, s * (hl - 11), 9.15, -s * (Math.PI / 2) - half, -s * (Math.PI / 2) + half, 14)
    out.push([-0.12, s * (hl - 11), 0.12, s * (hl - 11)])
    const [line, box] = [s * hl, s * (hl - 5.5)]
    out.push([-9.16, line, -9.16, box], [9.16, line, 9.16, box], [-9.16, box, 9.16, box])
    for (const t of [-1, 1]) {
      const to = Math.atan2(-s, -t)
      arc(t * hw, line, 1, to - Math.PI / 4, to + Math.PI / 4, 5)
    }
  }
  return out
}

export class Builder {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly color: number[] = []
  readonly uv: number[] = []
  buffers(): MeshBuffers {
    return { position: new Float32Array(this.position), normal: new Float32Array(this.normal), color: new Float32Array(this.color), uv: new Float32Array(this.uv) }
  }
}
/** sRGB hex to linear, as vertex colours are read. */
export function linear(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
}

const STEEL = '#dfe5e8'
export type UV = readonly [number, number, number, number]

export function makeKit(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>) {
  const { toWorld, heading } = stadiumFrame(info)
  const [bowl, frame] = [new Builder(), new Builder()]
  const solid: number[] = []
  const rails: Part[] = []
  const lamps: Part[] = []

  /** A flat quad a-b-c-d facing `out` (local e, y, n). */
  const quad = (to: Builder, a: P3, b: P3, c: P3, d: P3, out: P3, color: string, uv?: UV, collide = false): void => {
    const pts = [a, b, c, d].map(([e, y, n]) => toWorld(e, y, n))
    const o = toWorld(out[0], out[1], out[2])
    const zero = toWorld(0, 0, 0)
    const [p, q, r, s] = pts as [P3, P3, P3, P3]
    const [ux, uy, uz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]
    const [vx, vy, vz] = [s[0] - q[0], s[1] - q[1], s[2] - q[2]]
    let [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const l = Math.hypot(x, y, z)
    if (l < 1e-6) return
    ;[x, y, z] = [x / l, y / l, z / l]
    const flip = x * (o[0] - zero[0]) + y * (o[1] - zero[1]) + z * (o[2] - zero[2]) < 0
    if (flip) [x, y, z] = [-x, -y, -z]
    const [u0, v0, u1, v1] = uv ?? [0, 0, 0, 0]
    const uvs: P2[] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
    const rgb = linear(color)
    for (const i of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      to.position.push(...pts[i]!)
      to.normal.push(x, y, z)
      to.color.push(...rgb)
      to.uv.push(...uvs[i]!)
    }
    if (collide) solid.push(...p, ...q, ...r, ...p, ...r, ...s)
  }
  /** Box between two points: w across (horizontal), h in the vertical plane of the beam. */
  const beam = (a: P3, b: P3, w: number, h: number, color: string, collide = false): void => {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l = Math.hypot(dx, dy, dz) || 1
    const f: P3 = [dx / l, dy / l, dz / l]
    const flat = Math.hypot(f[0], f[2])
    // For a post, "across" is e and "in plane" is n.
    const s: P3 = flat > 0.05 ? [-f[2] / flat, 0, f[0] / flat] : [1, 0, 0]
    const t: P3 = flat > 0.05 ? [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]] : [0, 0, 1]
    const c = (p: P3, i: number, j: number): P3 => [p[0] + (s[0] * i * w + t[0] * j * h) / 2, p[1] + (s[1] * i * w + t[1] * j * h) / 2, p[2] + (s[2] * i * w + t[2] * j * h) / 2]
    const neg = (v: P3): P3 => [-v[0], -v[1], -v[2]]
    quad(frame, c(a, -1, 1), c(a, 1, 1), c(b, 1, 1), c(b, -1, 1), t, color, undefined, collide)
    quad(frame, c(a, -1, -1), c(a, 1, -1), c(b, 1, -1), c(b, -1, -1), neg(t), color, undefined, collide)
    quad(frame, c(a, 1, -1), c(a, 1, 1), c(b, 1, 1), c(b, 1, -1), s, color, undefined, collide)
    quad(frame, c(a, -1, -1), c(a, -1, 1), c(b, -1, 1), c(b, -1, -1), neg(s), color, undefined, collide)
    quad(frame, c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1), neg(f), color)
    quad(frame, c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1), f, color)
  }
  const box = (e0: number, e1: number, y0: number, y1: number, n0: number, n1: number, color: string, collide = false): void =>
    beam([(e0 + e1) / 2, y0, (n0 + n1) / 2], [(e0 + e1) / 2, y1, (n0 + n1) / 2], e1 - e0, n1 - n0, color, collide)
  const wall = (a: P2, b: P2, y0: number, y1: number, out: P2, color: string, collide = false): void =>
    quad(frame, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [out[0], 0, out[1]], color, undefined, collide)
  /** Straight tube between two points, drawn as an instance. */
  const rail = (a: P3, b: P3, thick = 0.06, color: string = STEEL): void => {
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2])
    if (flat < 0.01) rails.push({ position: toWorld(a[0], (a[1] + b[1]) / 2, a[2]), yaw: 0, scale: [thick, Math.abs(b[1] - a[1]), thick], color })
    else rails.push({ position: toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), yaw: heading(b[0] - a[0], b[2] - a[2]), scale: [thick, thick, flat], color })
  }
  /** Handrail with posts between two points at floor level. */
  const railing = (a: P3, b: P3, height = 1.05, color: string = STEEL): void => {
    for (const k of [1, 0.55]) rail([a[0], a[1] + height * k, a[2]], [b[0], b[1] + height * k, b[2]], 0.055, color)
    rail(a, [a[0], a[1] + height, a[2]], 0.06, color)
    solid.push(...toWorld(...a), ...toWorld(...b), ...toWorld(b[0], b[1] + height, b[2]), ...toWorld(...a), ...toWorld(b[0], b[1] + height, b[2]), ...toWorld(a[0], a[1] + height, a[2]))
  }
  /** Everything solid, as one triangle soup. */
  const collider = (): { vertices: Float32Array; indices: Uint32Array } => {
    const vertices = new Float32Array(solid)
    return { vertices, indices: Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i) }
  }
  return { toWorld, heading, bowl, frame, solid, rails, lamps, quad, beam, box, wall, rail, railing, collider }
}
