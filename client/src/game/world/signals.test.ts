import { describe, expect, it } from 'vitest'
import { newAhead } from '../vehicle/traffic'
import { CYCLE, lightAt, redAhead, SIGNALS, toLine } from './signals'

const busy = SIGNALS.find((s) => s.lines.length === 4 && new Set(s.lines.map((l) => l.turn)).size === 2)!
/** The way of a car that starts `back` metres before a line and goes straight on. */
const way = (l: (typeof busy.lines)[number], back: number, turned = 0) => {
  const a = newAhead()
  a.from = 0
  const yaw = l.yaw + turned
  for (let n = 0; n < a.xs.length; n++) {
    a.xs[n] = l.x + Math.sin(yaw) * (n * 2 - back)
    a.zs[n] = l.z + Math.cos(yaw) * (n * 2 - back)
    a.yaws[n] = yaw
  }
  return a
}

describe('traffic lights', () => {
  it('stand on hundreds of real corners', () => {
    expect(SIGNALS.length).toBeGreaterThan(800)
    // Bv. Oroño and Av. Pellegrini.
    expect(SIGNALS.some((s) => Math.hypot(s.x + 2300, s.z - 860) < 400)).toBe(true)
  })
  it('never let both streets go', () => {
    const seen = new Set<string>()
    for (let t = 0; t < CYCLE; t += 0.1) {
      const [a, b] = [lightAt(busy, 0, t), lightAt(busy, 1, t)]
      seen.add(a)
      const go = (l: string): boolean => l === 'green' || l === 'amber'
      expect(go(a) && go(b)).toBe(false)
    }
    expect([...seen].sort()).toEqual(['amber', 'green', 'ready', 'red'])
  })
  it('stop whoever comes up to the line, and nobody going the other way', () => {
    const l = busy.lines[0]!
    expect(toLine(way(l, 15), 0, l)).toBeCloseTo(15, 1)
    expect(toLine(way(l, 15, Math.PI), 0, l)).toBe(Infinity)
    expect(toLine(way(l, -3), 0, l)).toBe(Infinity)
    let red = 0
    let green = 0
    for (let t = 0; t < CYCLE; t += 0.5) redAhead(way(l, 15), 0, 8, t) < 16 ? red++ : green++
    expect(red).toBeGreaterThan(20)
    expect(green).toBeGreaterThan(20)
  })
})
