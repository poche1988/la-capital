/** Deterministic seeded random numbers (mulberry32). Same seed => same world on every client and the server. */
export type Rng = () => number

export function createRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Derives an independent stream seed so each block generates the same content regardless of iteration order. */
export function deriveSeed(seed: number, key: number): number {
  return Math.imul(seed ^ Math.imul(key + 1, 0x9e3779b1), 0x85ebca6b) >>> 0
}

export function range(rng: Rng, min: number, max: number): number {
  return min + rng() * (max - min)
}

export function intRange(rng: Rng, min: number, max: number): number {
  return Math.floor(range(rng, min, max + 1))
}

export function pick<T>(rng: Rng, items: readonly [T, ...T[]]): T {
  return items[Math.floor(rng() * items.length)] ?? items[0]
}
