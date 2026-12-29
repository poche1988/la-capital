import { describe, expect, it } from 'vitest'
import { CHATS } from './bank'
import { castFor, ofTheStreet, pickChat, type Neighbour } from './chats'
import { echo, roomFor, through } from './mix'

const here = { walls: 0.5, noise: 0, inside: false }
describe('the mixing desk', () => {
  it('makes far voices duller and more echo than voice', () => {
    const near = through(1, 0.02, true, here)
    const far = through(0.12, 0.5, true, here)
    expect(far.cutoff).toBeLessThan(near.cutoff)
    expect(far.street / far.dry).toBeGreaterThan(near.street / near.dry * 2)
  })
  it('has no street echo in the open', () => {
    expect(through(0.5, 0.1, true, { ...here, walls: 0 }).street).toBe(0)
  })
  it('muffles what is behind a wall or a car window', () => {
    const free = through(0.5, 0.1, true, here)
    for (const w of [through(0.5, 0.1, false, here), through(0.5, 0.1, true, { ...here, inside: true })]) {
      expect(w.dry).toBeLessThan(free.dry * 0.6)
      expect(w.cutoff).toBeLessThan(2000)
    }
  })
  it('raises voices over noise by at most 5 dB', () => {
    const k = through(0.5, 0.1, true, { ...here, noise: 3 }).dry / through(0.5, 0.1, true, here).dry
    expect(20 * Math.log10(k)).toBeGreaterThan(3)
    expect(20 * Math.log10(k)).toBeLessThan(5)
  })
  it('makes room for a voice close by and not for a murmur', () => {
    expect(20 * Math.log10(roomFor(1))).toBeCloseTo(-6.9, 0)
    expect(roomFor(0.05)).toBe(1)
  })
  it('makes echoes of the same power whatever the place, dying to nothing', () => {
    let s = 1
    const roll = (): number => (s = (s * 16807) % 2147483647) / 2147483647
    const e = echo(24000, 0.8, [[0.02, 0.8]], 0.1, roll)
    expect(e.reduce((a, v) => a + v * v, 0)).toBeCloseTo(1, 3)
    expect(Math.max(...e.slice(-1200).map(Math.abs))).toBeLessThan(0.01)
  })
})

describe('conversations', () => {
  const man = (id: string): Neighbour => ({ id, x: 0, z: 0, female: false })
  const woman = (id: string): Neighbour => ({ id, x: 0, z: 0, female: true })
  it('answers soon, and never before the other has nearly finished', () => {
    expect(CHATS.length).toBeGreaterThan(1)
    for (const c of CHATS) {
      for (const [who, start, seconds, gap] of c.t) {
        expect(who).toBeLessThan(c.v.length)
        expect(start >= 0 && seconds > 0.2).toBe(true)
        expect(gap).toBeGreaterThanOrEqual(-0.15)
        expect(gap).toBeLessThanOrEqual(c.v.length > 1 ? 0.5 : 1.8)
      }
      // The turns are in the file one after another.
      c.t.slice(1).forEach((t, i) => expect(t[1]).toBeGreaterThanOrEqual(c.t[i]![1] + c.t[i]![2] - 0.01))
    }
  })
  it('gives women the voices of women', () => {
    const c = { v: 'MF', t: [] }
    expect(castFor(c, [woman('a'), man('b')], false)?.map((p) => p.id)).toEqual(['b', 'a'])
    expect(castFor(c, [man('a'), man('b')], false)).toBeNull()
    expect(castFor(c, [woman('a'), man('b')], true)).toBeNull()
  })
  it('finds one for two lads, not the one just heard, and none for whoever has no recording', () => {
    const pair = [[man('a'), man('b')]]
    const first = pickChat(pair, () => false, [])!
    expect(ofTheStreet(CHATS[first.n]!)).toBe(false)
    expect(pickChat(pair, () => false, [first.n])!.n).not.toBe(first.n)
    expect(pickChat([[woman('a'), woman('b')]], () => false, [])).toBeNull()
    expect(pickChat(pair, () => true, [])).toBeNull()
  })
})
