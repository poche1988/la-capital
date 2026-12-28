import { describe, expect, it } from 'vitest'
import { createRng } from '../world/rng'
import type { ChunkData } from '../realWorld/types'
import { FIELD, kickBall, newMatch, stepMatch } from './football'
import { findGatherings } from './gatherings'

const open = { occupied: () => false, onRoad: () => false, wet: () => false, taken: () => false, free: () => true }
const park = (size: number): ChunkData => ({ id: '0_0', cx: 0, cz: 0, buildings: [], roads: [], trees: [], areas: [{ id: 'p', kind: 'park', ring: [5, 5, size, 5, size, size, 5, size] }] })

describe('football in the park', () => {
  it('is played: goals are scored, everybody stays around and the ball never leaves for good', () => {
    const m = newMatch(3)
    const rng = createRng(7)
    let far = 0
    for (let i = 0; i < 60 * 180; i++) {
      stepMatch(m, 1 / 60, rng)
      far = Math.max(far, Math.abs(m.ball.x) / FIELD.long, Math.abs(m.ball.z) / FIELD.wide, ...m.players.map((p) => Math.abs(p.x) / FIELD.long))
      expect(Number.isFinite(m.ball.x + m.ball.y + m.players[0]!.x)).toBe(true)
    }
    expect(m.score[0] + m.score[1]).toBeGreaterThan(2)
    expect(m.score[0] + m.score[1]).toBeLessThan(80)
    expect(far).toBeLessThan(3)
  })
  it('goes on when somebody leaves, and lets a stranger kick the ball', () => {
    const m = newMatch(3)
    m.players[0]!.out = true
    const at = { x: m.players[0]!.x, z: m.players[0]!.z }
    kickBall(m, 0, 1, 10, 2)
    stepMatch(m, 1 / 60)
    expect(m.ball.vz).toBeGreaterThan(5)
    for (let i = 0; i < 300; i++) stepMatch(m, 1 / 60)
    expect(m.players[0]).toMatchObject(at)
  })
})

describe('gatherings', () => {
  it('fill a big lawn with games and rounds of mate, spaced out and always in the same places', () => {
    const found = findGatherings([park(245)], open)
    const kinds = new Set(found.map((g) => g.kind))
    expect(kinds.has('picado') && kinds.has('mate')).toBe(true)
    for (const a of found) for (const b of found) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(13)
    expect(findGatherings([park(245)], open)).toEqual(found)
  })
  it('need room', () => {
    expect(findGatherings([park(18)], open).some((g) => g.kind === 'picado')).toBe(false)
    expect(findGatherings([park(245)], { ...open, onRoad: () => true })).toEqual([])
  })
})
