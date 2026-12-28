import { describe, expect, it } from 'vitest'
import { AT_ONCE, CLOSE, footwork, newBrawler, RING, stepBrawler, type Plan } from './brawler'
import { defend, kickAt, MOVES, nextMove, PARRY } from './moves'

describe('combinations', () => {
  it('go jab, cross, kick and start again', () => {
    expect(nextMove(null, 0, false)).toBe('jab')
    expect(nextMove('jab', 0.1, false)).toBeNull()
    expect(nextMove('jab', 0.4, false)).toBe('cross')
    expect(nextMove('cross', 0.5, false)).toBe('kick')
    expect(nextMove('kick', 0.6, false)).toBe('jab')
    expect(nextMove('jab', 2, false)).toBe('jab')
    expect(nextMove(null, 0, true)).toBe('flying')
  })
  it('kicks reach furthest at the impact', () => {
    const m = MOVES.kick
    const reach = (t: number): number => kickAt(t, m).ahead
    expect(reach(m.impact)).toBeGreaterThan(0.95)
    expect(reach(0)).toBeLessThan(0.3)
    expect(kickAt(m.time, m).weight).toBeCloseTo(0)
  })
})

describe('defence', () => {
  const up = { guard: 1, dodge: 9 }
  it('covers the front only, and not against a kick', () => {
    expect(defend(up, 0.2, false)).toBe('blocked')
    expect(defend(up, 2.8, false)).toBe('hit')
    expect(defend(up, 0, true)).toBe('hit')
    expect(defend({ guard: -1, dodge: 9 }, 0, false)).toBe('hit')
  })
  it('parries just in time, kicks too, and dodges anything', () => {
    expect(defend({ guard: PARRY / 2, dodge: 9 }, 0, true)).toBe('parried')
    expect(defend({ guard: -1, dodge: 0.1 }, 3, true)).toBe('dodged')
  })
})

/** One fighter against somebody who stands still. */
function spar(nerve: number, seconds: number, turn = true, threatened = false, seed = 7): { blows: number; plans: Set<Plan>; near: number } {
  let s = seed
  const roll = (): number => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  const b = newBrawler(nerve)
  let dist = 6
  const out = { blows: 0, plans: new Set<Plan>(), near: 0 }
  const dt = 1 / 60
  for (let t = 0; t < seconds; t += dt) {
    if (stepBrawler(b, { dist, turn, threatened }, roll, dt) === 'throw') out.blows++
    out.plans.add(b.plan)
    dist = Math.max(0.7, dist - footwork(b, dist).ahead * dt)
    if (dist < CLOSE + 0.2) out.near += dt
  }
  return out
}

describe('street fighters', () => {
  it('come in, strike and get out again', () => {
    const r = spar(0.6, 20)
    expect(r.blows).toBeGreaterThan(6)
    expect([...r.plans]).toEqual(expect.arrayContaining(['circle', 'close', 'strike', 'back']))
    expect(r.near).toBeLessThan(14)
  })
  it('wait for their turn at a distance', () => {
    const r = spar(0.9, 15, false)
    expect(r.blows).toBe(0)
    expect(r.near).toBe(0)
    expect(RING).toBeGreaterThan(MOVES.jab.range)
    expect(AT_ONCE).toBeGreaterThan(0)
  })
  it('trained ones attack more than frightened ones', () => {
    const sum = (n: number): number => [3, 11, 29, 57].reduce((a, seed) => a + spar(n, 20, true, false, seed).blows, 0)
    expect(sum(0.95)).toBeGreaterThan(sum(0.05))
  })
})
