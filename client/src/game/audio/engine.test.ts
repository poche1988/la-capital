import { describe, expect, it } from 'vitest'
import { engineNote, gearAndRpm } from './engine'

describe('engine sound model', () => {
  it('idles in first gear and shifts up with speed, dropping the revs at each shift', () => {
    expect(gearAndRpm(0)).toEqual({ gear: 1, rpm: 850 })
    const beforeShift = gearAndRpm(6.9)
    const afterShift = gearAndRpm(7.2)
    expect(beforeShift.gear).toBe(1)
    expect(afterShift.gear).toBe(2)
    expect(afterShift.rpm).toBeLessThan(beforeShift.rpm)
    expect(gearAndRpm(40).gear).toBe(5)
    expect(gearAndRpm(-5).gear).toBe(1)
  })

  it('maps revs to a four-cylinder note and opens up with the throttle', () => {
    expect(engineNote(0, 0).hz).toBeCloseTo(850 / 30)
    expect(engineNote(10, 1).cutoff).toBeGreaterThan(engineNote(10, 0).cutoff)
    expect(engineNote(10, 1).gain).toBeGreaterThan(engineNote(10, 0).gain)
  })
})
