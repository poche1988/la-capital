import { SPECIES, type ForestTree } from './forestLod'

/** Surveyed park tree: x, z, kind (0 broadleaf, 1 columnar, 2 palm), crown radius, angle. */
export type ParkTree = readonly [number, number, number, number, number]

/** The park lake, roughly: trees this close to the water are drawn as the more open jacarandas. */
function speciesFor(kind: number, angle: number): number {
  if (kind === 2) return SPECIES.palm
  if (kind === 1) return SPECIES.alamo
  if (angle < 0.9) return SPECIES.jacaranda
  return angle < 3.8 ? SPECIES.tipa : SPECIES.platano
}

/** Trees at the surveyed positions plus a low shrub or two inside each planting circle. */
export function parkForest(trees: readonly ParkTree[]): ForestTree[] {
  const out: ForestTree[] = []
  for (const [x, z, kind, r, a] of trees) {
    const vary = 1 + 0.16 * Math.cos(3.1 * a)
    const height = kind === 2 ? 9.5 + 1.6 * Math.sin(a) : Math.min(14.5, Math.max(6.5, r * 2.9 * vary))
    out.push({ x, z, species: speciesFor(kind, a), height, yaw: a })
    if (kind === 2) continue
    // Keep the understory inside the already cleared planting radius, and leave some trunks bare.
    const shrubs = Math.floor(a * 3.7) % 3
    for (let k = 0; k < shrubs; k++) {
      const angle = a * 7.3 + k * 2.4
      const distance = r * (0.34 + 0.14 * Math.sin(k * 4.2 + a))
      const size = Math.min(1.25, r * 0.36) * (0.8 + 0.3 * Math.abs(Math.sin(a + 2 * k)))
      out.push({ x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance, species: SPECIES.bush, height: size, yaw: angle })
    }
  }
  return out
}
