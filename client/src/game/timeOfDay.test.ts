import { describe, expect, it } from 'vitest'
import { fogDensity, nextPreset, normaliseHour, skyAt } from './timeOfDay'

describe('timeOfDay', () => {
  it('is bright by day and dark at night', () => {
    expect(skyAt(13).night).toBe(0)
    expect(skyAt(23).night).toBe(1)
    expect(skyAt(13).sunDir.y).toBeGreaterThan(0.8)
  })
  it('dusk preset has a low orange sun in the west', () => {
    const s = skyAt(19)
    expect(s.sunDir.y).toBeGreaterThan(0)
    expect(s.sunDir.y).toBeLessThan(0.25)
    expect(s.sunDir.x).toBeLessThan(-0.5)
    expect(s.sunColor.r).toBeGreaterThan(s.sunColor.b)
  })
  it('wraps hours and cycles presets', () => {
    expect(normaliseHour(25)).toBe(1)
    expect(normaliseHour(-1)).toBe(23)
    expect(nextPreset(13)).toBe(19.8)
    expect(nextPreset(19.8)).toBe(23)
    expect(nextPreset(23)).toBe(9)
  })
  it('fog density is higher for shorter view distance', () => {
    expect(fogDensity(100, 1)).toBeGreaterThan(fogDensity(300, 1))
  })
})
