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
