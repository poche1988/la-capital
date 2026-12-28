import { describe, expect, it } from 'vitest'
import { blend, firing, LAYERS, tone } from './engine'

describe('engine sound', () => {
  it('goes from idle to the red line', () => {
    expect(firing('car', 0)).toBeCloseTo(850 / 30)
    expect(firing('car', 1)).toBe(210)
    expect(firing('moto', 1)).toBe(75)
  })
  it('mixes at most two recordings, evenly loud, close to the speed they were recorded at', () => {
    for (const kind of ['car', 'moto'] as const) {
      expect(LAYERS[kind].length).toBeGreaterThan(4)
      for (let revs = 0; revs <= 1; revs += 0.05) {
        const parts = blend(kind, firing(kind, revs)).filter((p) => p.gain > 0.001)
        expect(parts.length).toBeLessThanOrEqual(2)
        expect(parts.reduce((s, p) => s + p.gain ** 2, 0)).toBeCloseTo(1)
        for (const p of parts) expect(p.rate > 0.5 && p.rate < 1.9, `${kind} ${revs} ${p.rate}`).toBe(true)
      }
    }
  })
  it('opens up with the throttle', () => {
    expect(tone(0.5, 1).cutoff).toBeGreaterThan(tone(0.5, 0).cutoff)
    expect(tone(0.5, 1).gain).toBeGreaterThan(tone(0.5, 0).gain)
  })
})
