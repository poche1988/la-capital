/** Water thrown up and rings spreading over it. Anybody adds them; WaterFx.tsx draws them from fixed pools. */
export interface Drop {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  life: number
  readonly max: number
  /** Height of the water it falls back to. */
  readonly floor: number
}
export interface Ring {
  readonly x: number
  readonly z: number
  /** Height over the ground of the place. */
  readonly y: number
  readonly reach: number
  life: number
  readonly max: number
}
export const DROPS = 90
export const RINGS = 28
export const drops: Drop[] = []
export const rings: Ring[] = []

function ring(x: number, z: number, y: number, reach: number, max: number): void {
  if (rings.length >= RINGS) rings.shift()
  rings.push({ x, z, y, reach, life: 0, max })
}

/** Something hits the water with `force` 0…1; `width` is about its half size. */
export function splash(x: number, z: number, y: number, force: number, width = 0.5): void {
  const n = Math.round(5 + 22 * force * Math.min(1.4, width))
  for (let i = 0; i < n; i++) {
    if (drops.length >= DROPS) drops.shift()
    const a = Math.random() * Math.PI * 2
    const out = (0.6 + Math.random()) * (0.8 + 3 * force)
    drops.push({ x: x + Math.cos(a) * width, y, z: z + Math.sin(a) * width, vx: Math.cos(a) * out, vy: (1.5 + 6 * force) * (0.5 + Math.random() * 0.6), vz: Math.sin(a) * out, size: (0.25 + 0.7 * force) * (0.6 + Math.random() * 0.7), life: 0, max: 0.7 + force * 0.7, floor: y })
  }
  ring(x, z, y, width * 2 + 4 * force, 1.6 + force)
  if (force > 0.4) ring(x, z, y, width * 3 + 7 * force, 2.6)
}

const owed = new Map<number, number>()
/** The wake of something moving through the water at `speed` m/s. */
export function wake(id: number, x: number, z: number, y: number, speed: number, dt: number): void {
  const v = Math.abs(speed)
  const due = (owed.get(id) ?? 0) + dt * (0.8 + Math.min(5, v * 0.9))
  if (due < 1) {
    owed.set(id, due)
    return
  }
  owed.set(id, 0)
  ring(x, z, y, 1.6 + Math.min(2.6, v * 0.35), 1.5)
  if (v > 3) splash(x, z, y, Math.min(0.35, v * 0.03), 0.9)
}
