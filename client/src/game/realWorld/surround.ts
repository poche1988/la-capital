import { createRng, deriveSeed, range } from '../world/rng'
import type { Box } from '../world/types'
import { SPECIES } from './forestLod'
import { addTree, type TreeSet } from './trees'

/** Trees, palms and the fronds of the palms that ring a stadium. */
export interface Surround extends TreeSet {
  readonly palmTrunks: Box[]
  readonly fronds: Box[]
}

export interface SurroundFrame {
  readonly cx: number
  readonly cz: number
  readonly yaw: number
}

const FRONDS = ['#3f7a35', '#4a8a3a', '#356b30'] as const
const PALM_TRUNK = '#8d7d68'
const CORNER_BAND = 26
const SPACING = 6

function addPalm(set: Surround, x: number, z: number, rng: () => number): void {
  const height = range(rng, 12, 19)
  const lean = range(rng, -0.35, 0.35)
  set.palmTrunks.push({ position: [x, height / 2, z], scale: [0.5 + rng() * 0.12, height, 0.5 + rng() * 0.12], color: PALM_TRUNK, rot: [lean * 0.15, 0, lean * 0.15] })
  const top: [number, number, number] = [x - lean * height * 0.08, height, z + lean * height * 0.08]
  const count = 9
  const base = rng() * Math.PI
  const color = FRONDS[Math.floor(rng() * FRONDS.length)] ?? FRONDS[0]
  for (let i = 0; i < count; i++) {
    const yaw = base + (i / count) * Math.PI * 2
    const length = range(rng, 4.2, 5.6)
    const droop = range(rng, 0.35, 0.8)
    const reach = (length / 2) * Math.cos(droop)
    set.fronds.push({
      position: [top[0] + Math.sin(yaw) * reach, top[1] - (length / 2) * Math.sin(droop) + 0.2, top[2] + Math.cos(yaw) * reach],
      scale: [range(rng, 0.8, 1.3), 0.1, length],
      color,
      rot: [droop, yaw, 0],
    })
  }
  set.forest.push({ x, z, species: SPECIES.palm, height: height * 0.82, yaw: base })
  set.crowns.push({ position: [top[0], top[1] + 0.2, top[2]], scale: [1.4, 1.1, 1.4], color: '#4d6b34' })
}

/**
 * Vegetation around a stadium: a jittered ring of broad-leaf trees and palms in the band just outside the stands.
 * The ring hugs a superellipse fitted to the structure, so the corners, where there is no upper tier, show the
 * trees and palms through the gap exactly as in the real ground. Deterministic; `half` is the structure's
 * half-extent in the pitch-local frame ([along, across]).
 */
export function stadiumSurround(frame: SurroundFrame, half: readonly [number, number], blocked?: (x: number, z: number) => boolean): Surround {
  const set: Surround = { trunks: [], crowns: [], cones: [], palmTrunks: [], fronds: [], forest: [] }
  const [ex, ez] = half
  const n = 3.2
  const cos = Math.cos(frame.yaw)
  const sin = Math.sin(frame.yaw)
  const reachX = ex + CORNER_BAND
  const reachZ = ez + CORNER_BAND
  const norm = (x: number, z: number, a: number, b: number): number => (Math.abs(x) / a) ** n + (Math.abs(z) / b) ** n
  for (let gx = Math.floor(-reachX / SPACING); gx <= Math.ceil(reachX / SPACING); gx++)
    for (let gz = Math.floor(-reachZ / SPACING); gz <= Math.ceil(reachZ / SPACING); gz++) {
      const rng = createRng(deriveSeed(4242, gx * 73856093 + gz * 19349663))
      const x = (gx + rng()) * SPACING
      const z = (gz + rng()) * SPACING
      if (norm(x, z, ex + 3, ez + 3) < 1 || norm(x, z, reachX, reachZ) > 1 || rng() < 0.2) continue
      const corner = Math.abs(x) / ex > 0.55 && Math.abs(z) / ez > 0.55
      const [wx, wz] = [frame.cx + x * cos + z * sin, frame.cz - x * sin + z * cos]
      if (blocked?.(wx, wz)) continue
      if (rng() < (corner ? 0.5 : 0.25)) addPalm(set, wx, wz, rng)
      else addTree(set, wx, wz, rng)
    }
  return set
}
