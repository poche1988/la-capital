import { describe, expect, it } from 'vitest'
import type { ChunkData } from '../realWorld/types'
import { moodOf } from './barra'
import { findBarras } from './gatherings'

const chunk = (cx: number, cz: number): ChunkData => {
  const [x, z] = [cx * 250, cz * 250]
  return { id: `${cx}_${cz}`, cx, cz, buildings: [], areas: [], trees: [], roads: [{ id: `a${cx}_${cz}`, kind: 'residential', width: 8, points: [x + 20, z + 100, x + 230, z + 100] }] }
}
const open = { occupied: () => false, onRoad: () => false, wet: () => false, taken: () => false, free: () => true }
const area = (x: number, z: number): ChunkData[] => Array.from({ length: 25 }, (_, i) => chunk(Math.floor(x / 250) + (i % 5) - 2, Math.floor(z / 250) + Math.floor(i / 5) - 2))

describe('barras', () => {
  it('stand on the pavement of their own zone, looking at the street', () => {
    for (const [x, z, club] of [[-2750, 1500, 'fiebre'], [-4000, -3700, 'guerreros']] as const) {
      const found = findBarras(area(x, z), open, [])
      expect(found.length).toBeGreaterThan(4)
      for (const g of found) {
        expect(g.club).toBe(club)
        const kerb = Math.floor(g.z / 250) * 250 + 100
        const off = g.z - kerb
        expect(Math.abs(off)).toBeCloseTo(5.7)
        // Local +x, where they look, points back to the middle of the street.
        expect(Math.sign(-Math.sin(g.yaw))).toBe(-Math.sign(off))
      }
    }
    expect(findBarras(area(-700, -100), open, [])).toEqual([])
  })
  it('guard the streets of their ground more jealously', () => {
    const walking = { driving: false, armed: false, warned: true }
    expect(moodOf('fiebre', 'guerreros', 28, { ...walking, guard: 1 }, 0.9)).toBe('attack')
    expect(moodOf('fiebre', 'guerreros', 28, walking, 0)).toBeNull()
    expect(moodOf('fiebre', 'guerreros', 12, { ...walking, warned: false, guard: 1 }, 0)).toBe('insult')
    expect(moodOf('fiebre', 'guerreros', 12, { ...walking, truce: true, painting: true }, 0.9)).toBe('attack')
  })
  it('cheer their own, insult or attack the rival, and leave alone whoever shows no colours', () => {
    const walking = { driving: false, armed: false, warned: true }
    expect(moodOf('fiebre', 'fiebre', 8, walking, 0.1)).toBe('cheer')
    expect(moodOf('fiebre', null, 3, walking, 0)).toBeNull()
    expect(moodOf('fiebre', 'guerreros', 30, walking, 0)).toBeNull()
    expect(moodOf('fiebre', 'guerreros', 12, walking, 0.2)).toBe('attack')
    expect(moodOf('fiebre', 'guerreros', 12, walking, 0.6)).toBe('insult')
    expect(moodOf('fiebre', 'guerreros', 4, walking, 0.6)).toBe('attack')
    expect(moodOf('fiebre', 'guerreros', 15, { ...walking, warned: false, painting: true }, 0.95)).toBe('attack')
    expect(moodOf('fiebre', 'guerreros', 4, { ...walking, warned: false }, 0)).toBe('insult')
    expect(moodOf('fiebre', 'guerreros', 4, { ...walking, truce: true }, 0)).toBe('insult')
    expect(moodOf('fiebre', 'guerreros', 4, { driving: true, armed: false }, 0)).toBe('insult')
    expect(moodOf('fiebre', 'guerreros', 4, { driving: false, armed: true }, 0)).toBe('insult')
  })
})
