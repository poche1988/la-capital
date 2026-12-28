import type { Ahead } from '../vehicle/traffic'
import data from './signals.json'

/** Traffic lights on the corners that have them in the real city (tools/worldgen/signals.mjs). */
export interface StopLine {
  readonly x: number
  readonly z: number
  /** Heading of whoever has to stop here. */
  readonly yaw: number
  /** Of the roadway. */
  readonly width: number
  /** 0 the bigger street … 1 the one that crosses it. */
  readonly turn: 0 | 1
}
export interface Signal {
  readonly id: number
  readonly x: number
  readonly z: number
  readonly lines: readonly StopLine[]
}
export const SIGNALS: readonly Signal[] = (data as number[][]).map(([x, z, ...n], id) => ({
  id,
  x: x!,
  z: z!,
  lines: Array.from({ length: n.length / 5 }, (_, i) => ({ x: n[i * 5]!, z: n[i * 5 + 1]!, yaw: (n[i * 5 + 2]! * Math.PI) / 180, width: n[i * 5 + 3]! / 10, turn: n[i * 5 + 4]! as 0 | 1 })),
}))

export type Light = 'red' | 'ready' | 'green' | 'amber'
/** Seconds: green of the bigger street and of the other, amber, red for everybody, and red with amber before the green, as in Argentina. */
const GREEN = [24, 17] as const
const AMBER = 3
const CLEAR = 1.4
const READY = 1.4
const HALF = [GREEN[0] + AMBER + CLEAR, GREEN[1] + AMBER + CLEAR] as const
export const CYCLE = HALF[0] + HALF[1]

/** What a street sees at `now` seconds. The corners of an avenue follow each other at about 40 km/h: the green wave. */
export function lightAt(s: Signal, turn: 0 | 1, now: number): Light {
  const t = (((now - (s.x + s.z) / 11) % CYCLE) + CYCLE) % CYCLE
  const mine = turn === 0 ? t : (t - HALF[0] + CYCLE) % CYCLE
  if (mine < GREEN[turn]) return 'green'
  if (mine < GREEN[turn] + AMBER) return 'amber'
  return mine > CYCLE - READY ? 'ready' : 'red'
}
/** Everybody's clock. When there is a server, its time goes here. */
export const signalClock = (): number => Date.now() / 1000

const CELL = 120
const cells = new Map<string, Signal[]>()
for (const s of SIGNALS) {
  const key = `${Math.floor(s.x / CELL)}_${Math.floor(s.z / CELL)}`
  cells.set(key, [...(cells.get(key) ?? []), s])
}
export function* signalsNear(x: number, z: number, reach: number): Generator<Signal> {
  for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++)
    for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) for (const s of cells.get(`${i}_${j}`) ?? []) if (Math.hypot(s.x - x, s.z - z) < reach) yield s
}

const STEP = 2
/** Metres along the way ahead until a stop line is crossed in the direction it is for, or Infinity. */
export function toLine(a: Ahead, travelled: number, l: StopLine): number {
  if (Math.abs(l.x - a.xs[0]!) > 44 || Math.abs(l.z - a.zs[0]!) > 44) return Infinity
  const [sin, cos] = [Math.sin(l.yaw), Math.cos(l.yaw)]
  for (let n = 0; n + 1 < a.xs.length; n++) {
    const [dx, dz] = [l.x - a.xs[n]!, l.z - a.zs[n]!]
    const along = dx * sin + dz * cos
    const after = (l.x - a.xs[n + 1]!) * sin + (l.z - a.zs[n + 1]!) * cos
    if (along < 0 || after >= 0 || Math.abs(dx * cos - dz * sin) > l.width / 2 + 1 || Math.cos(a.yaws[n]! - l.yaw) < 0.7) continue
    return a.from + (n + along / (along - after)) * STEP - travelled
  }
  return Infinity
}

/** Room a driver has before the light they must stop at: Infinity if it is green, or too late to brake for an amber one. */
export function redAhead(a: Ahead, travelled: number, speed: number, now: number): number {
  let room = Infinity
  for (const s of signalsNear(a.xs[0]!, a.zs[0]!, 62)) {
    for (const l of s.lines) {
      const light = lightAt(s, l.turn, now)
      if (light === 'green') continue
      const d = toLine(a, travelled, l)
      if (d >= room || (light === 'amber' && d < 2 + (speed * speed) / 7)) continue
      room = d
    }
  }
  return room
}
