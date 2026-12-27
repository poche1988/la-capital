import { reliefAt, reliefStep, FINE_STEP } from '../../world/relief'
import type { ChunkBuilding } from './types'

export interface Level {
  /** Height the whole building is drawn at: the highest ground it touches. */
  readonly lift: number
  /** How far its foundations go down to reach the lowest ground. */
  readonly drop: number
}

const levels = new WeakMap<ChunkBuilding, Level>()

/** Buildings are level even where the street is not: they stand at the high side, on a base that fills the rest. */
export function levelOf(b: ChunkBuilding): Level {
  let level = levels.get(b)
  if (!level) {
    let [low, high] = [Infinity, -Infinity]
    for (let i = 0; i + 1 < b.footprint.length; i += 2) {
      const h = reliefAt(b.footprint[i]!, b.footprint[i + 1]!)
      ;[low, high] = [Math.min(low, h), Math.max(high, h)]
    }
    level = low > high ? { lift: 0, drop: 0 } : { lift: high, drop: high - low }
    levels.set(b, level)
  }
  return level
}

/** How much lower than drawn a neighbour's roof may be: party walls start that far below it, so no slot opens. */
export const slackAt = (x: number, z: number): number => (reliefAt(x, z) === 0 ? 0 : reliefStep(Math.floor(x / 250), Math.floor(z / 250)) === FINE_STEP ? 3 : 0.8)

/** Extends a per-vertex list of heights up to `count` vertices. */
export function fillLifts(lifts: number[], count: number, b: ChunkBuilding): void {
  const { lift } = levelOf(b)
  while (lifts.length < count) lifts.push(lift)
}

/** Rows of [x, y, z, yaw, w, h] are drawn with the ground under them; moves those of a building to its own level. */
export function raiseRows(rows: number[], from: number, b: ChunkBuilding): void {
  const { lift } = levelOf(b)
  for (let i = from; i < rows.length; i += 6) rows[i + 1]! += lift - reliefAt(rows[i]!, rows[i + 2]!)
}
