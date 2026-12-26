/** Species in forest.glb, in mesh-name order (tools/assets/forest.py). */
export const SPECIES = { tipa: 0, platano: 1, jacaranda: 2, alamo: 3, palm: 4, bush: 5 } as const

/** Height in metres each species was modelled at; instances scale relative to it. */
export const BASE_HEIGHT: readonly number[] = [10.4, 10.4, 10.2, 10.4, 10, 1.15]

export interface ForestTree {
  readonly x: number
  readonly z: number
  readonly species: number
  /** Metres. */
  readonly height: number
  readonly yaw: number
}

export interface LodRanges {
  /** Full model up to here (m). */
  readonly near: number
  /** Light model up to here. */
  readonly mid: number
  /** Impostor up to here; nothing beyond. */
  readonly far: number
}

/** 0 full, 1 light, 2 impostor, -1 hidden. Bushes are small, so they drop out early and have no impostor. */
export function lodFor(distanceSq: number, species: number, ranges: LodRanges): number {
  if (species === SPECIES.bush) {
    if (distanceSq < (ranges.near * 0.8) ** 2) return 0
    return distanceSq < (ranges.near * 1.7) ** 2 ? 1 : -1
  }
  if (distanceSq < ranges.near ** 2) return 0
  if (distanceSq < ranges.mid ** 2) return 1
  return distanceSq < ranges.far ** 2 ? 2 : -1
}
