/** Vocabulary shared by the facade geometry (worker), its shader and the tests. Pure. */

/** Metres covered by one bay and one storey, before stretching to fit the wall. */
export const BAY_WIDTH = 3.5
export const STOREY_HEIGHT = 3.2

/** What a wall panel holds. The shader draws the opening, its depth and the room behind it. */
export const Bay = { Blank: 0, Window: 1, Balcony: 2, Vent: 3, Door: 4, Shop: 5, Garage: 6, Party: 7, Lobby: 8, Rail: 9, Barred: 10, Balusters: 11 } as const
export type BayType = (typeof Bay)[keyof typeof Bay]

/** Wall finish the shader projects over the bare wall. */
export const Finish = { Plaster: 0, Brick: 1, Concrete: 2, Stone: 3 } as const
export type FinishType = (typeof Finish)[keyof typeof Finish]

/** Window families; `style = era + 4 * variant` (0…7), the variant changing joinery and blind colours. */
export const Era = { Modern: 0, Old: 1, Rational: 2, Tower: 3 } as const
export type EraType = (typeof Era)[keyof typeof Era]

/** Panel description in one float that survives interpolation: bay type + 16 × finish + 64 × style. */
export const packCode = (bay: BayType, finish: FinishType, style: number): number => bay + 16 * finish + 64 * style
export const unpackCode = (code: number) => ({ bay: code % 16, finish: Math.floor(code / 16) % 4, style: Math.floor(code / 64) })

/** Shop signs: 4 × 8 boards painted on one texture. */
export const SIGN_COLS = 4
export const SIGN_ROWS = 8

/**
 * Rosario mix: low houses are often exposed brick (ladrillo visto), mid-century towers bare concrete, the rest painted plaster.
 * Deterministic per building seed.
 */
export function facadeFinish(seed: number, storeys: number): FinishType {
  const pick = (seed >>> 13) % 100
  if (storeys <= 3) return pick < 22 ? Finish.Brick : Finish.Plaster
  if (storeys >= 7) return pick < 20 ? Finish.Concrete : pick < 34 ? Finish.Brick : Finish.Plaster
  return pick < 18 ? Finish.Brick : pick < 28 ? Finish.Concrete : Finish.Plaster
}

/** Italianate houses are always plastered and only survive low; towers with floor-to-ceiling glass are the newest. */
export function facadeEra(seed: number, storeys: number): EraType {
  const pick = (seed >>> 17) % 100
  if (storeys <= 3) return pick < 42 ? Era.Old : pick < 76 ? Era.Modern : Era.Rational
  if (storeys <= 6) return pick < 14 ? Era.Old : pick < 46 ? Era.Modern : pick < 76 ? Era.Rational : Era.Tower
  return pick < 45 ? Era.Tower : pick < 74 ? Era.Modern : Era.Rational
}
