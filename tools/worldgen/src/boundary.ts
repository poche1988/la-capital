/**
 * The playable city: Rosario inside the Avenida de Circunvalación (RNA008), closed on the east by the Paraná.
 * The boundary is the outer envelope of the avenue seen from the city centre (max radius per angular bin), with the
 * river side (bins with no avenue) left wide open and the north/south cut at the avenue's two ends.
 */
import { clipRing, pointInRing, round1 } from './geom.ts'

export interface Boundary {
  /** Closed-by-convention ring, flat [x, z, ...]. */
  readonly ring: number[]
  readonly zMin: number
  readonly zMax: number
}

const BINS = 360
const RIVER_RADIUS = 20_000
/** Keeps the avenue itself (and its service roads) inside. */
const MARGIN = 80
const MAX_GAP = 20

/** `lines` are polylines (flat [x, z, ...]) of the avenue; `centre` is a point well inside the city. */
export function envelope(lines: readonly number[][], centre: readonly [number, number]): Boundary {
  if (!lines.some((line) => line.length >= 4)) throw new Error('Missing Circunvalación geometry')
  const radius = new Float64Array(BINS).fill(-1)
  let [zMin, zMax] = [Infinity, -Infinity]
  const add = (x: number, z: number): void => {
    const [dx, dz] = [x - centre[0], z - centre[1]]
    const bin = Math.floor(((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI)) * BINS) % BINS
    radius[bin] = Math.max(radius[bin] ?? -1, Math.hypot(dx, dz))
    zMin = Math.min(zMin, z)
    zMax = Math.max(zMax, z)
  }
  for (const line of lines)
    for (let i = 0; i + 1 < line.length; i += 2) {
      const [x, z] = [line[i] ?? 0, line[i + 1] ?? 0]
      add(x, z)
      if (i + 3 < line.length) {
        // densify so long straight segments fill every bin they cross
        const [x2, z2] = [line[i + 2] ?? x, line[i + 3] ?? z]
        const steps = Math.ceil(Math.hypot(x2 - x, z2 - z) / 5)
        for (let s = 1; s < steps; s++) add(x + ((x2 - x) * s) / steps, z + ((z2 - z) * s) / steps)
      }
    }
  // Short gaps (bins the avenue skipped) are interpolated; only the long river-side gap stays open.
  for (let b = 0; b < BINS; b++) {
    if ((radius[b] ?? -1) >= 0 || (radius[(b + BINS - 1) % BINS] ?? -1) < 0) continue
    let len = 0
    while (len < BINS && (radius[(b + len) % BINS] ?? -1) < 0) len++
    if (len >= MAX_GAP || len === BINS) continue
    const r0 = radius[(b + BINS - 1) % BINS] ?? 0
    const r1 = radius[(b + len) % BINS] ?? 0
    for (let k = 0; k < len; k++) radius[(b + k) % BINS] = r0 + ((r1 - r0) * (k + 1)) / (len + 1)
  }
  const ring: number[] = []
  for (let b = 0; b < BINS; b++) {
    const r = (radius[b] ?? -1) < 0 ? RIVER_RADIUS : (radius[b] ?? 0) + MARGIN
    const a = ((b + 0.5) / BINS) * 2 * Math.PI - Math.PI
    ring.push(Math.round(centre[0] + Math.cos(a) * r), Math.round(centre[1] + Math.sin(a) * r))
  }
  return { ring, zMin: zMin - MARGIN, zMax: zMax + MARGIN }
}

/** Fold the latitude cutoffs and the downloaded river extent into the same polygon sent to the client. */
export function boundToExtract(b: Boundary, [west, south]: [number, number], [east, north]: [number, number]): Boundary {
  const zMin = Math.max(north, b.zMin)
  const zMax = Math.min(south, b.zMax)
  const ring = round1(clipRing(b.ring, west, zMin, east, zMax))
  if (ring.length < 6) throw new Error('City boundary outside the extract')
  return { ring, zMin, zMax }
}

export function insideBoundary(b: Boundary, x: number, z: number): boolean {
  return z >= b.zMin && z <= b.zMax && pointInRing(b.ring, x, z)
}
