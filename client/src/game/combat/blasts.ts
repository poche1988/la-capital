/** Explosions waiting to be felt: Vehicle.tsx sets them off, StreetFights and the vehicles take the blow, BlastFx draws them. */
export interface Blast {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly byPlayer: boolean
  /** The vehicle that blew up, which does not hurt itself again. */
  readonly source: number
  readonly at: number
}
export const BLAST_RADIUS = 9
let serial = 0
export const blasts = { list: [] as (Blast & { readonly id: number })[] }

export function detonate(b: Omit<Blast, 'at'>, now = performance.now()): void {
  blasts.list = blasts.list.filter((o) => now - o.at < 1000)
  blasts.list.push({ ...b, at: now, id: ++serial })
}

/** Calls back for each explosion newer than `seen`; returns the newest one to remember. */
export function felt(seen: number, on: (b: Blast) => void): number {
  let last = seen
  for (const b of blasts.list)
    if (b.id > seen) {
      on(b)
      last = Math.max(last, b.id)
    }
  return last
}
export const newestBlast = (): number => serial

/** 1 at the centre … 0 at the edge. */
export const blastAt = (b: Pick<Blast, 'x' | 'y' | 'z'>, x: number, y: number, z: number): number => Math.max(0, 1 - Math.hypot(b.x - x, (b.y - y) * 1.4, b.z - z) / BLAST_RADIUS)
