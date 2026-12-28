import { LOOPS, type LoopName } from './bank'

/**
 * Engines are recordings held at a few speeds of rotation (docs/AUDIO.md). In between, the two nearest play together, each
 * a little faster or slower than recorded, so the note goes up smoothly and never sounds like a tape.
 */
export type EngineKind = 'car' | 'moto'
const names = (kind: EngineKind): LoopName[] => (Object.keys(LOOPS) as LoopName[]).filter((n) => n.startsWith(kind) && /\d$/.test(n)).sort()
export const LAYERS: Readonly<Record<EngineKind, readonly LoopName[]>> = { car: names('car'), moto: names('moto') }

/** Idle and red line (rpm), and how many explosions a second each rpm is: four cylinders, or one. */
const RANGE = { car: [850, 6300, 1 / 30], moto: [1500, 9000, 1 / 120] } as const

/** Explosions a second at `revs` 0 idle … 1 red line. */
export function firing(kind: EngineKind, revs: number): number {
  const [idle, red, per] = RANGE[kind]
  return (idle + (red - idle) * Math.min(1.05, Math.max(0, revs))) * per
}

/** Volume and speed of each recording for that rhythm. The squares of the volumes add up to 1. */
export function blend(kind: EngineKind, hz: number): { gain: number; rate: number }[] {
  const at = LAYERS[kind].map((n) => LOOPS[n][2] ?? 1)
  let i = 0
  while (i < at.length - 2 && hz > at[i + 1]!) i++
  const k = Math.min(1, Math.max(0, Math.log(hz / at[i]!) / Math.log(at[i + 1]! / at[i]!)))
  return at.map((base, n) => ({ gain: n === i ? Math.cos((k * Math.PI) / 2) : n === i + 1 ? Math.sin((k * Math.PI) / 2) : 0, rate: Math.min(1.9, Math.max(0.5, hz / base)) }))
}

/** How loud and how bright it runs: closed throttle muffles it. */
export const tone = (revs: number, load: number): { gain: number; cutoff: number } => ({ gain: 0.3 + 0.4 * load + 0.2 * revs, cutoff: 700 + 2600 * revs + 5200 * load })
