import type { BreedId } from './breeds'
import type { DogState } from './pose'
import { clear, route, type Free } from './route'

/** A dog of the street, one on a lead, or one of the police. */
export interface Dog extends DogState {
  readonly id: number
  readonly breed: BreedId
  readonly coat: string
  role: 'stray' | 'pet' | 'police'
  /** Walker on the other end of the lead. */
  owner: string | null
  mode: 'wander' | 'rest' | 'chase' | 'greet' | 'heel' | 'attack' | 'scared'
  /** Seconds left of the current mode. */
  left: number
  /** Where it is going. */
  tx: number
  tz: number
  /** Seconds until the next bark and the next bite. */
  nextBark: number
  nextBite: number
  /** Way round what stands between it and its goal, and seconds until it is looked for again. */
  path: [number, number][]
  plan: number
  fade: number
}

export const dogs: Dog[] = []
export const MAX_DOGS = 14
let serial = 1
export function newDog(breed: BreedId, coat: string, role: Dog['role'], x: number, z: number, scale = 1): Dog {
  return { id: serial++, breed, coat, role, owner: null, mode: role === 'police' ? 'attack' : role === 'pet' ? 'heel' : 'wander', left: 2, tx: x, tz: z, nextBark: 1, nextBite: 0, path: [], plan: 0, fade: 1, x, z, y: 0, yaw: Math.random() * 6, speed: 0, run: Math.random(), scale, sit: 0, lie: 0, headYaw: 0, headPitch: 0, wag: 0, bark: 9, time: Math.random() * 9 }
}

/** How many strays a place has: packs in the settlements, one or two in the neighbourhoods, hardly any downtown. */
export const strayCount = (danger: number): number => (danger > 0.9 ? 6 : danger > 0.8 ? 4 : danger > 0.3 ? 2 : danger > 0.2 ? 1 : 0)
/** Whether a walker takes a dog out, and which one. Fixed for each person. */
export function petOf(id: string): BreedId | null {
  // Those already in the park (social/SocialLife.tsx) have theirs lying next to them.
  if (id.startsWith('social')) return null
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h >>>= 0
  if (h % 100 >= 13) return null
  return (['bulldog', 'salchicha', 'bulldog', 'salchicha', 'callejero'] as const)[(h >>> 8) % 5]!
}
/** Dogs of the police out at each number of stars. */
export const k9Count = (stars: number): number => (stars >= 4 ? 2 : stars >= 2 ? 1 : 0)

/**
 * Heading to take for a point with walls in between: straight if the way is open, else along a path that is looked for
 * again every second or so. Null when there is no way at all.
 */
export function wayRound(d: Dog, x: number, z: number, free: Free, dt: number): number | null {
  d.plan -= dt
  if (clear(d.x, d.z, x, z, free)) {
    d.path.length = 0
    d.plan = 0
    return Math.atan2(x - d.x, z - d.z)
  }
  if (d.plan <= 0) {
    d.path = route(d.x, d.z, x, z, free)
    d.plan = 0.9 + (d.id % 5) * 0.12
  }
  while (d.path.length > 1 && (Math.hypot(d.path[0]![0] - d.x, d.path[0]![1] - d.z) < 0.3 || clear(d.x, d.z, ...d.path[1]!, free))) d.path.shift()
  const next = d.path[0]
  return next ? Math.atan2(next[0] - d.x, next[1] - d.z) : null
}

const SLIDES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5]
/** One step ahead, sliding along a wall that is brushed. False when it cannot move. */
export function step(d: Dog, free: Free, dt: number): boolean {
  for (const a of SLIDES) {
    const go = d.speed * dt * Math.cos(a)
    const [x, z] = [d.x + Math.sin(d.yaw + a) * go, d.z + Math.cos(d.yaw + a) * go]
    if (!free(x, z)) continue
    d.x = x
    d.z = z
    d.run += go
    return true
  }
  d.speed *= 0.6
  return false
}

/** Turns towards a point and gets there at `pace`, easing in and out. Returns the distance left. */
export function goTo(d: Dog, x: number, z: number, pace: number, dt: number, stop = 0.4, heading = Math.atan2(x - d.x, z - d.z)): number {
  const [dx, dz] = [x - d.x, z - d.z]
  const far = Math.hypot(dx, dz)
  const want = far > stop ? Math.min(pace, (far - stop) * 3 + 0.3) : 0
  d.speed += (want - d.speed) * (1 - Math.exp(-6 * dt))
  if (far > 0.05 && want > 0.05) {
    const off = heading - d.yaw
    d.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-(5 + d.speed) * dt))
  }
  return far
}
