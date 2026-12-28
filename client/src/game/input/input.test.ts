import { describe, expect, it } from 'vitest'
import { clamp, isSprinting, readAxes, STICK_RUN, stickFromOffset } from './input'
import { chaseYaw, wrapAngle } from '../camera/chase'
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
    expect(isSprinting(new Set(['Space']))).toBe(false) // jumps
    expect(isSprinting(new Set(['KeyW']))).toBe(false)
    expect(clamp(5, 0, 3)).toBe(3)
  })

  it('maps the touch joystick to clamped analog axes with a dead zone', () => {
    expect(stickFromOffset(3, -2, 56)).toEqual({ x: 0, z: 0 })
    const up = stickFromOffset(0, -28, 56)
    expect(up.x).toBeCloseTo(0)
    expect(up.z).toBeCloseTo(0.5)
    const far = stickFromOffset(300, 0, 56)
    expect(far.x).toBeCloseTo(1)
    expect(far.z).toBeCloseTo(0)
  })

  it('adds the stick to the keys and runs when the stick is pushed to the edge', () => {
    expect(readAxes(new Set(['KeyW']), { x: 0.4, z: 0.6 })).toEqual({ x: 0.4, z: 1 })
    expect(isSprinting(new Set(), { x: 0, z: 0.5 })).toBe(false)
    expect(isSprinting(new Set(), { x: 0, z: STICK_RUN })).toBe(true)
  })
})

describe('chase camera', () => {
  it('sits behind the car and turns the short way round', () => {
    expect(chaseYaw(0)).toBeCloseTo(Math.PI)
    expect(wrapAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2)
    expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2)
    expect(wrapAngle(0.3)).toBeCloseTo(0.3)
  })
})

describe('quality', () => {
  it('falls back to medium for unknown values', () => {
    expect(parseLevel('ultra')).toBe('medium')
    expect(parseLevel(null)).toBe('medium')
    expect(parseLevel('low')).toBe('low')
  })

  it('offers Ultra only where WebGPU exists', () => {
    expect(parseLevel('ultra', ['low', 'medium', 'high', 'ultra'])).toBe('ultra')
    expect(QUALITY_PRESETS.ultra.renderer).toBe('webgpu')
    expect(QUALITY_PRESETS.high.renderer).toBe('webgl')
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
