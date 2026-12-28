import clipping, { type Polygon, type Ring } from 'polygon-clipping'
import { pointInRing } from './areas'
import { ringBox, villasIn, type Villa } from './barrios'
import { hashString } from './mesh'
import type { ChunkBuilding, ChunkData, ChunkRoad } from './types'

/**
 * The settlements as they are built: the map only has part of their homes, drawn as blocks. The rest is filled with
 * small irregular houses along narrow passages, up to the number the national register gives. Deterministic.
 */
const CHUNK = 250
/** Frontage of a house, its depth, and the passages between rows and across them. */
const WIDE = [4.2, 7.2] as const
const DEEP = 7
const PASSAGE = 1.7
const ACROSS = 34
/** Shares of the lot tried in turn: along the front, then in depth. */
const FITS = [[0, 1, 0, 1], [0, 1, 0, 0.62], [0, 1, 0.38, 1], [0, 0.62, 0, 1], [0.38, 1, 0, 1], [0, 0.65, 0, 0.6], [0.35, 1, 0, 0.6], [0, 0.65, 0.4, 1], [0.35, 1, 0.4, 1]] as const
const LOW = 2.6
const HIGH = 5.35

const noise = (i: number, j: number, k: number): number => Math.abs(Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453) % 1

/** One storey, mostly; the second one goes up when there is money for the slab. */
export const villaHeight = (id: string): number => {
  const h = hashString(id)
  return (h % 100 < 24 ? HIGH : LOW) + ((h >>> 9) % 40) / 100
}

/** Direction of the longest street or wall in the settlement: rows follow it. */
function lean(villa: Villa, roads: readonly ChunkRoad[], buildings: readonly ChunkBuilding[]): number {
  let [best, yaw] = [0, 0]
  const longest = (p: readonly number[], close: boolean): void => {
    for (let i = 0; i + (close ? 1 : 3) < p.length; i += 2) {
      const [a, b, c, d] = [p[i]!, p[i + 1]!, p[(i + 2) % p.length]!, p[(i + 3) % p.length]!]
      const l = Math.hypot(c - a, d - b)
      if (l > best && pointInRing(villa.ring, (a + c) / 2, (b + d) / 2)) [best, yaw] = [l, Math.atan2(d - b, c - a)]
    }
  }
  for (const r of roads) longest(r.points, false)
  if (best < 12) for (const b of buildings) longest(b.footprint, true)
  return yaw
}

const segment = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(ax + dx * t - px, az + dz * t - pz)
}

const middle = (f: readonly number[]): [number, number] => {
  let [x, z] = [0, 0]
  for (let i = 0; i + 1 < f.length; i += 2) [x, z] = [x + (2 * f[i]!) / f.length, z + (2 * f[i + 1]!) / f.length]
  return [x, z]
}

export function villaChunk(chunk: ChunkData): ChunkData {
  const here = villasIn(chunk.cx, chunk.cz)
  if (!here.length) return chunk
  const buildings: ChunkBuilding[] = chunk.buildings.map((b) => {
    const [x, z] = middle(b.footprint)
    return here.some((v) => pointInRing(v.ring, x, z)) ? { ...b, kind: 'villa', height: villaHeight(b.id) } : b
  })
  const added: ChunkBuilding[] = []
  const boxes = buildings.map((b) => ringBox(b.footprint))
  const [x0, z0, x1, z1] = [chunk.cx * CHUNK, chunk.cz * CHUNK, (chunk.cx + 1) * CHUNK, (chunk.cz + 1) * CHUNK]
  const blockers = chunk.areas.filter((a) => a.kind === 'water' || a.kind === 'pitch')
  for (const v of here) {
    const yaw = lean(v, chunk.roads, buildings)
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    // One frame for the whole settlement, so that rows go on across sectors that lean the same way.
    const box = ringBox(v.ring)
    const [ox, oz] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
    const reach = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2
    const ways: number[][] = []
    for (const r of chunk.roads)
      for (let i = 0; i + 3 < r.points.length; i += 2) {
        const w = [...r.points.slice(i, i + 4), r.width / 2 + (r.kind === 'footway' || r.kind === 'service' ? 0.5 : 2.5)]
        if (Math.max(w[0]!, w[2]!) > box[0] - 8 && Math.min(w[0]!, w[2]!) < box[2] + 8 && Math.max(w[1]!, w[3]!) > box[1] - 8 && Math.min(w[1]!, w[3]!) < box[3] + 8) ways.push(w)
      }
    const solids = buildings.filter((_, i) => boxes[i]![0] < box[2] + 9 && boxes[i]![2] > box[0] - 9 && boxes[i]![1] < box[3] + 9 && boxes[i]![3] > box[1] - 9)
    const solidBoxes = solids.map((b) => ringBox(b.footprint))
    const free = (x: number, z: number): boolean =>
      pointInRing(v.ring, x, z) &&
      !solids.some((b, i) => x > solidBoxes[i]![0] && x < solidBoxes[i]![2] && z > solidBoxes[i]![1] && z < solidBoxes[i]![3] && pointInRing(b.footprint, x, z)) &&
      !ways.some((w) => segment(x, z, w[0]!, w[1]!, w[2]!, w[3]!) < w[4]!) &&
      !blockers.some((a) => pointInRing(a.ring, x, z))
    const rows = Math.ceil(reach / DEEP)
    const key = hashString(v.name) % 997
    for (let j = -rows; j <= rows; j++) {
      // Two rows back to back, then a passage.
      const pair = Math.floor(j / 2)
      const far = pair * (2 * DEEP + PASSAGE) + (j - pair * 2) * DEEP
      if (Math.abs(far) > reach) continue
      for (let t = -reach, i = 0; t < reach; i++) {
        const w = WIDE[0] + (WIDE[1] - WIDE[0]) * noise(i, j, key)
        const from = t
        t += w
        if (Math.floor(t / ACROSS) !== Math.floor(from / ACROSS)) t += PASSAGE
        if (noise(i, j, key + 1) < 0.07) continue
        const [mx, mz] = [from + w / 2, far + DEEP / 2]
        const [sx, sz] = [ox + mx * c - mz * s, oz + mx * s + mz * c]
        if (sx < x0 || sx >= x1 || sz < z0 || sz >= z1) continue
        // Nobody built with a square: each corner is off by a hand or two, and some leave a yard.
        const deep = DEEP * (noise(i, j, key + 2) < 0.3 ? 0.72 : 0.97)
        const near = j - pair * 2 === 0 ? far : far + DEEP - deep
        // What does not fit whole goes up smaller, against whatever is there.
        for (const [a0, a1, d0, d1] of FITS) {
          const [left, right, front, back] = [from + w * a0, from + w * a1, near + deep * d0, near + deep * d1]
          const [ax, az] = [(left + right) / 2, (front + back) / 2]
          const [x, z] = [ox + ax * c - az * s, oz + ax * s + az * c]
          const corner = (u: number, q: number, k: number): [number, number] => {
            const [a, b] = [u + (noise(i, j, key + k) - 0.5) * 0.5, q + (noise(i, j, key + k + 5) - 0.5) * 0.7]
            return [Math.round((ox + a * c - b * s) * 100) / 100, Math.round((oz + a * s + b * c) * 100) / 100]
          }
          const ring = [corner(left + 0.1, front, 3), corner(right - 0.1, front, 4), corner(right - 0.1, back, 5), corner(left + 0.1, back, 6)]
          const mid = (a: number, b: number): [number, number] => [(ring[a]![0] + ring[b]![0]) / 2, (ring[a]![1] + ring[b]![1]) / 2]
          if (![...ring, mid(0, 1), mid(1, 2), mid(2, 3), mid(3, 0), [x, z] as [number, number]].every(([a, b]) => free(a, b))) continue
          const footprint = ring.flat()
          if (solids.some((b) => pointInRing(footprint, b.footprint[0]!, b.footprint[1]!) || pointInRing(footprint, ...middle(b.footprint)))) continue
          const id = `v${key}_${i}_${j}`
          added.push({ id, footprint, height: villaHeight(id), kind: 'villa' })
          break
        }
      }
    }
  }
  const dirt = here.map((v, i) => ({ id: `dirt-${v.name}-${i}`, kind: 'dirt' as const, ring: v.ring, name: v.name }))
  return { ...chunk, buildings: [...buildings, ...added], areas: [...dirt, ...chunk.areas] }
}

/** The map draws a row of houses as one block. Cut to the size of a home, each with its own height and wall. */
export function splitVillas(buildings: readonly ChunkBuilding[]): ChunkBuilding[] {
  return buildings.flatMap((b) => {
    if (b.kind !== 'villa' || b.id.startsWith('v')) return [b]
    const f = b.footprint
    let [area, best, yaw] = [0, 0, 0]
    for (let i = 0; i + 1 < f.length; i += 2) {
      const [a, c, d, e] = [f[i]!, f[i + 1]!, f[(i + 2) % f.length]!, f[(i + 3) % f.length]!]
      area += a * e - d * c
      const l = Math.hypot(d - a, e - c)
      if (l > best) [best, yaw] = [l, Math.atan2(e - c, d - a)]
    }
    if (Math.abs(area) / 2 < 95) return [b]
    const [ox, oz, c, s] = [f[0]!, f[1]!, Math.cos(yaw), Math.sin(yaw)]
    const ring: Ring = []
    let [u0, v0, u1, v1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i + 1 < f.length; i += 2) {
      const [dx, dz] = [f[i]! - ox, f[i + 1]! - oz]
      const [u, v] = [dx * c + dz * s, dz * c - dx * s]
      ;[u0, v0, u1, v1] = [Math.min(u0, u), Math.min(v0, v), Math.max(u1, u), Math.max(v1, v)]
      ring.push([u, v])
    }
    ring.push(ring[0]!)
    const [nu, nv] = [Math.max(1, Math.round((u1 - u0) / 7.5)), Math.max(1, Math.round((v1 - v0) / 8.5))]
    if (nu * nv > 120) return [b]
    const out: ChunkBuilding[] = []
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const [a, d] = [u0 + ((u1 - u0) * i) / nu, v0 + ((v1 - v0) * j) / nv]
        const [e, g] = [a + (u1 - u0) / nu, d + (v1 - v0) / nv]
        const cell: Polygon = [[[a, d], [e, d], [e, g], [a, g], [a, d]]]
        try {
          clipping.intersection([ring], cell).forEach(([edge], k) => {
            let size = 0
            for (let q = 1; q < edge!.length; q++) size += edge![q - 1]![0] * edge![q]![1] - edge![q]![0] * edge![q - 1]![1]
            if (Math.abs(size) / 2 < 6) return
            const id = `${b.id}.${i}.${j}.${k}`
            out.push({ ...b, id, height: villaHeight(id), footprint: edge!.slice(0, -1).flatMap(([u, v]) => [ox + u * c - v * s, oz + u * s + v * c]) })
          })
        } catch {
          return [b]
        }
      }
    return out.length ? out : [b]
  })
}
