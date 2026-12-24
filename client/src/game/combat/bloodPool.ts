/** Pooled blood droplets and ground stains, drawn by <Blood />. */
export const DROPS = 360
export const STAINS = 140
export const GRAVITY = 13

export interface Drop {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  floor: number
  life: number
  size: number
}

export interface Stain {
  x: number
  y: number
  z: number
  size: number
  grow: number
  age: number
  turn: number
}

export const drops: Drop[] = []
export const stains: Stain[] = []
let nextStain = 0

/** Sprays `count` droplets from a wound, mostly along (dx, dz). `floor` is the ground height under it. */
export function spawnBlood(x: number, y: number, z: number, dx: number, dz: number, count: number, force: number, floor: number): void {
  for (let i = 0; i < count; i++) {
    if (drops.length >= DROPS) drops.shift()
    const spread = force * (0.35 + Math.random() * 0.65)
    drops.push({
      x,
      y,
      z,
      vx: dx * spread + (Math.random() - 0.5) * force * 0.7,
      vy: Math.random() * force * 0.75 + 0.6,
      vz: dz * spread + (Math.random() - 0.5) * force * 0.7,
      floor,
      life: 2.5,
      size: 0.6 + Math.random() * 0.9,
    })
  }
}

/** A stain on the ground that spreads to `size` metres across over `grow` seconds (a pool under a body). */
export function spawnStain(x: number, y: number, z: number, size: number, grow = 0.15): void {
  const s: Stain = { x, y: y + 0.012 + (nextStain % 7) * 0.0015, z, size, grow: Math.max(0.05, grow), age: 0, turn: Math.random() * Math.PI }
  stains[nextStain % STAINS] = s
  nextStain++
}
