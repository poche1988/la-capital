import { reliefAt } from '../../world/relief'
import { pointInRing } from '../realWorld/areas'
import { ringBox } from '../realWorld/barrios'
import type { ChunkData } from '../realWorld/types'
import { FIELD } from './football'

/** Where people get together in the parks: a kick-about, a round of mate on deck chairs, a barbecue, a chat. */
export type Kind = 'picado' | 'mate' | 'asado' | 'charla'
export interface Gathering {
  readonly id: string
  readonly kind: Kind
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly seed: number
}
/** Trunks and posts of the loaded sectors, [x, z, radius, height], left here by RealWorld. */
export const planted: { posts: readonly (readonly [number, number, number, number])[]; version: number; park: readonly (readonly [number, number, number, number])[] } = { posts: [], park: [], version: 0 }
/** Whether a box on the ground is free of all of them. */
export function trunkTest(posts: typeof planted.posts): (x: number, z: number, yaw: number, long: number, wide: number) => boolean {
  const cells = new Map<string, (readonly number[])[]>()
  for (const t of posts) {
    const key = `${Math.floor(t[0] / 16)}_${Math.floor(t[1] / 16)}`
    const list = cells.get(key)
    if (list) list.push(t)
    else cells.set(key, [t])
  }
  return (x, z, yaw, long, wide) => {
    const [s, c, reach] = [Math.sin(yaw), Math.cos(yaw), Math.hypot(long, wide)]
    for (let i = Math.floor((x - reach) / 16); i <= Math.floor((x + reach) / 16); i++)
      for (let j = Math.floor((z - reach) / 16); j <= Math.floor((z + reach) / 16); j++)
        for (const t of cells.get(`${i}_${j}`) ?? []) {
          const [dx, dz] = [t[0]! - x, t[1]! - z]
          if (Math.abs(dx * s + dz * c) < long + 0.3 && Math.abs(dx * c - dz * s) < wide + 0.3) return false
        }
    return true
  }
}

const STEP = 27
const ROOM: Record<Kind, readonly [number, number]> = { picado: [FIELD.long + 2, FIELD.wide + 1.5], mate: [2.8, 2.8], asado: [3, 3], charla: [1.6, 1.6] }
const LAWNS = new Set(['park', 'grass', 'pitch'])
const noise = (a: number, b: number, c: number): number => Math.abs(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453) % 1

export interface Around {
  readonly occupied: (x: number, z: number) => boolean
  readonly onRoad: (x: number, z: number) => boolean
  readonly wet: (x: number, z: number) => boolean
  readonly taken: (x: number, z: number) => boolean
  /** Whether a box on the ground (half length, half width) is free of trunks, benches and walls. */
  readonly free: (x: number, z: number, yaw: number, long: number, wide: number) => boolean
}

export function findGatherings(chunks: readonly ChunkData[], w: Around): Gathering[] {
  const out: Gathering[] = []
  const areas = new Map(chunks.flatMap((c) => c.areas).filter((a) => LAWNS.has(a.kind)).map((a) => [a.id, a]))
  const here = new Set(chunks.map((c) => `${c.cx}_${c.cz}`))
  const loaded = (x: number, z: number): boolean => here.has(`${Math.floor(x / 250)}_${Math.floor(z / 250)}`)
  const waters = chunks.flatMap((c) => c.areas).filter((a) => a.kind === 'water')
  const fits = (kind: Kind, ring: readonly number[], x: number, z: number, yaw: number): boolean => {
    const [l, d] = ROOM[kind]
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
    const level = reliefAt(x, z)
    if (w.occupied(x, z) || w.onRoad(x, z) || !w.free(x, z, yaw, l, d)) return false
    for (let u = -l; u <= l + 0.01; u += l / Math.ceil(l / 1.6))
      for (let v = -d; v <= d + 0.01; v += d / Math.ceil(d / 1.6)) {
        const [px, pz] = [x + u * s + v * c, z + u * c - v * s]
        if (!pointInRing(ring, px, pz) || w.occupied(px, pz) || w.onRoad(px, pz) || w.wet(px, pz) || w.taken(px, pz) || waters.some((a) => pointInRing(a.ring, px, pz)) || Math.abs(reliefAt(px, pz) - level) > 0.9) return false
      }
    return true
  }
  const add = (kind: Kind, x: number, z: number, yaw: number, seed: number): void => void out.push({ id: `social-${Math.round(x)}_${Math.round(z)}`, kind, x, z, yaw, seed })
  const lonely = (x: number, z: number, d: number): boolean => out.every((g) => Math.hypot(g.x - x, g.z - z) > d + (g.kind === 'picado' ? 9 : 0))
  // Mapped pitches first: they are for playing.
  for (const a of areas.values()) {
    if (a.kind !== 'pitch') continue
    const [x0, z0, x1, z1] = ringBox(a.ring)
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2]
    if (!loaded(x, z)) continue
    let [best, yaw] = [0, 0]
    for (let i = 0; i + 1 < a.ring.length; i += 2) {
      const [dx, dz] = [a.ring[(i + 2) % a.ring.length]! - a.ring[i]!, a.ring[(i + 3) % a.ring.length]! - a.ring[i + 1]!]
      if (Math.hypot(dx, dz) > best) [best, yaw] = [Math.hypot(dx, dz), Math.atan2(dx, dz)]
    }
    if (noise(x, z, 1) < 0.75 && fits('picado', a.ring, x, z, yaw)) add('picado', x, z, yaw, noise(x, z, 2))
  }
  for (const a of areas.values()) {
    if (a.kind === 'pitch') continue
    const [x0, z0, x1, z1] = ringBox(a.ring)
    if (x1 - x0 < 9 || z1 - z0 < 9) continue
    for (let i = Math.floor(x0 / STEP); i * STEP < x1; i++)
      for (let j = Math.floor(z0 / STEP); j * STEP < z1; j++) {
        const roll = noise(i, j, 3)
        for (let k = 0; k < 4; k++) {
          const [x, z] = [(i + 0.15 + 0.7 * noise(i, j, 4 + k)) * STEP, (j + 0.15 + 0.7 * noise(i, j, 9 + k)) * STEP]
          if (!loaded(x, z) || !pointInRing(a.ring, x, z)) continue
          // Room for a game is rare among the trees, so it goes first wherever there is any.
          const kind: Kind = k < 2 && roll < 0.62 ? 'picado' : noise(i, j, 14) < 0.62 ? 'mate' : noise(i, j, 14) < 0.76 ? 'asado' : 'charla'
          const yaw = noise(i, j, 15 + k) * Math.PI * 2
          if (!lonely(x, z, kind === 'picado' ? 34 : 13) || !fits(kind, a.ring, x, z, yaw)) continue
          add(kind, x, z, yaw, noise(i, j, 20))
          break
        }
      }
  }
  return out
}
