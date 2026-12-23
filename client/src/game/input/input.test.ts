import { describe, expect, it } from 'vitest'
import { clamp, isSprinting, readAxes } from './input'
import { parseLevel, QUALITY_PRESETS } from '../quality/quality'
import { CHUNK_SIZE } from '../../world/geoProjection'

describe('input', () => {
  it('reads movement axes from WASD', () => {
    expect(readAxes(new Set(['KeyW']))).toEqual({ x: 0, z: 1 })
    expect(readAxes(new Set(['KeyS', 'KeyA']))).toEqual({ x: -1, z: -1 })
    expect(readAxes(new Set(['KeyA', 'KeyD']))).toEqual({ x: 0, z: 0 })
  })

  it('detects sprint and clamps', () => {
    expect(isSprinting(new Set(['ShiftLeft']))).toBe(true)
    expect(isSprinting(new Set(['Space']))).toBe(true)
    expect(isSprinting(new Set(['KeyW']))).toBe(false)
    expect(clamp(5, 0, 3)).toBe(3)
  })
})

describe('quality', () => {
  it('falls back to medium for unknown values', () => {
    expect(parseLevel('ultra')).toBe('medium')
    expect(parseLevel(null)).toBe('medium')
    expect(parseLevel('low')).toBe('low')
  })

  it('disables shadows on low', () => {
    expect(QUALITY_PRESETS.low.shadows).toBe(false)
    expect(QUALITY_PRESETS.high.shadowMapSize).toBeGreaterThan(QUALITY_PRESETS.medium.shadowMapSize)
  })

  it('keeps the fog horizon inside the loaded window even at a chunk edge', () => {
    expect(QUALITY_PRESETS.low.chunkRadius).toBe(1)
    for (const preset of Object.values(QUALITY_PRESETS)) {
      expect(preset.chunkRadius * CHUNK_SIZE).toBeGreaterThan(preset.fogFar)
    }
  })
})
