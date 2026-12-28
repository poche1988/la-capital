import { describe, expect, it } from 'vitest'
import { ATLAS_H, COLS, designFor, DESIGNS, ROWS } from './murals'

const writers = (club: 'fiebre' | 'guerreros', strength: number) => {
  const count = { fiebre: 0, guerreros: 0, none: 0 }
  for (let i = 0; i < 4000; i++) count[DESIGNS[designFor(club, Math.imul(i, 2654435761) >>> 0, strength)]!.club ?? 'none']++
  return count
}

describe('painted walls', () => {
  it('fit the atlas, 16 of each club', () => {
    expect(DESIGNS.length).toBeLessThanOrEqual(COLS * ROWS)
    // Phones draw textures up to 4096.
    expect(ATLAS_H).toBeLessThanOrEqual(4096)
    expect(DESIGNS.slice(0, 16).every((d) => d.club === 'fiebre')).toBe(true)
    expect(DESIGNS.slice(16, 32).every((d) => d.club === 'guerreros')).toBe(true)
  })
  it('belong to the club of the block, and beside its ground the rival writes nothing', () => {
    const [border, home] = [writers('fiebre', 0), writers('guerreros', 1)]
    expect(border.fiebre).toBeGreaterThan(border.guerreros * 5)
    expect(border.guerreros).toBeGreaterThan(0)
    expect(home.fiebre).toBe(0)
    expect(home.guerreros).toBeGreaterThan(3300)
  })
})
