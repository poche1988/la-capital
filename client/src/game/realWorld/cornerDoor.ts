import type { Box } from '../world/types'

/**
 * Reusable corner passage: a real opening cut through the chamfered corner terrace, with concrete jambs and lintel
 * and a recessed pair of metal door leaves. All dimensions are fictional and configurable (gameplay, not survey data).
 */
export interface CornerDoorConfig {
  readonly width: number
  readonly height: number
  readonly jambWidth: number
  /** How far inside the passage the metal leaves are recessed, from where the roof of the passage starts. */
  readonly recess: number
  readonly leafThickness: number
}

export const DEFAULT_CORNER_DOOR: CornerDoorConfig = { width: 3.4, height: 3.1, jambWidth: 0.55, recess: 1.4, leafThickness: 0.14 }

/** A box placed in corner space: `u` along the corner's front line, `v` from the front face inwards, `y` up. */
export interface CornerPlacer {
  (list: Box[], u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, color: string): void
}

const CONCRETE_FRAME = '#a7a49c'
const METAL = '#3a3f46'
const METAL_LIGHT = '#6b7078'

/** Where the passage roof begins (first terrace step taller than the door), as a depth `v` from the front face. */
export function tunnelStart(door: CornerDoorConfig, run: number, rise: number): number {
  return Math.floor(door.height / rise) * run
}

/** Adds the jambs, lintel and metal leaves; the terrace boxes in the opening itself are built by the caller. */
export function buildCornerDoor(place: CornerPlacer, solids: Box[], door: CornerDoorConfig, run: number, rise: number): void {
  const hw = door.width / 2
  const v0 = tunnelStart(door, run, rise)
  // Frame: lintel beam across the mouth of the passage and a plinth strip on each jamb.
  place(solids, -hw - door.jambWidth, hw + door.jambWidth, door.height, door.height + 0.55, v0 - 0.35, v0 + 0.9, CONCRETE_FRAME)
  for (const s of [-1, 1] as const) {
    const [a, b] = s < 0 ? [-hw - door.jambWidth, -hw] : [hw, hw + door.jambWidth]
    place(solids, a - 0.1 * (s < 0 ? 1 : -1), b + 0.1 * (s < 0 ? -1 : 1), 0, door.height + 0.55, v0 - 0.35, v0 + 0.35, CONCRETE_FRAME)
  }
  // Metal leaves swung open against the jambs, so the passage reads as an exit and stays clear.
  const vd = v0 + door.recess
  for (const s of [-1, 1] as const) {
    const [a, b] = s < 0 ? [-hw, -hw + door.leafThickness] : [hw - door.leafThickness, hw]
    place(solids, a, b, 0, door.height - 0.12, vd, vd + hw, METAL)
    place(solids, a, b, 1.0, 1.25, vd + hw, vd + hw + 0.1, METAL_LIGHT)
  }
}
