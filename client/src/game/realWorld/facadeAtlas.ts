/** Layout of the procedural facade atlas: one column per style, one row per bay type. Pure, so geometry and tests share it. */
export const ATLAS_COLS = 8
export const ATLAS_ROWS = 4
export const CELL_W = 192
export const CELL_H = 176
export const ATLAS_W = ATLAS_COLS * CELL_W
export const ATLAS_H = ATLAS_ROWS * CELL_H

/** Metres covered by one atlas cell. */
export const BAY_WIDTH = 3.5
export const STOREY_HEIGHT = 3.2

export const Bay = { Door: 0, Shop: 1, Window: 2, Balcony: 3 } as const
export type BayType = (typeof Bay)[keyof typeof Bay]

const INSET_PX = 1.5

/** UV rectangle of a cell; v grows upward (canvas textures are flipped). */
export function cellUV(col: number, row: number): { u0: number; u1: number; vBottom: number; vTop: number } {
  return {
    u0: (col * CELL_W + INSET_PX) / ATLAS_W,
    u1: ((col + 1) * CELL_W - INSET_PX) / ATLAS_W,
    vTop: 1 - (row * CELL_H + INSET_PX) / ATLAS_H,
    vBottom: 1 - ((row + 1) * CELL_H - INSET_PX) / ATLAS_H,
  }
}

/** Wall finish drawn by the facade shader over the plain atlas plaster. */
export const Finish = { Plaster: 0, Brick: 1, Concrete: 2 } as const
export type FinishType = (typeof Finish)[keyof typeof Finish]

/** The finish is packed into the per-bay attribute: `finish * FINISH_STRIDE + bay`, bay ids staying below the stride. */
export const FINISH_STRIDE = 8192

/**
 * Rosario mix: low houses are often exposed brick (ladrillo visto), mid-century towers bare concrete, the rest painted plaster.
 * Deterministic per building seed.
 */
export function facadeFinish(seed: number, storeys: number): FinishType {
  const pick = (seed >>> 13) % 100
  if (storeys <= 3) return pick < 26 ? Finish.Brick : Finish.Plaster
  if (storeys >= 7) return pick < 18 ? Finish.Concrete : pick < 28 ? Finish.Brick : Finish.Plaster
  return pick < 15 ? Finish.Brick : pick < 24 ? Finish.Concrete : Finish.Plaster
}

/** Width and height of the opening as fractions of the bay. */
export const openings = [[0.42,0.58],[0.36,0.64],[0.4,0.6],[0.5,0.5],[0.34,0.66],[0.44,0.52],[0.38,0.62],[0.46,0.56]] as const
