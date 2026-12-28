import { describe, expect, it } from 'vitest'
import { VOICES } from './bank'
import { letterOf, REMARKS } from './playerVoice'
import { linesFor, WORDS } from './voices'

describe('who says what', () => {
  it('the player has a line for every occasion, whoever they are', () => {
    for (const what of Object.keys(REMARKS)) for (const id of ['logo', 'chori'] as const) expect(VOICES[what + letterOf(id)]?.length, what + id).toBeGreaterThan(0)
  })
  it('everybody has words for everything, and the kids of the street do not talk like a clerk', () => {
    for (const words of WORDS) for (const female of [true, false]) for (const rough of [true, false]) for (const who of [1, 2]) expect(VOICES[linesFor(words, who, female, rough)!], `${words} ${female} ${rough}`).toBeDefined()
    expect(linesFor('hey', 2, false, true)).toMatch(/hey[QP]/)
    expect(linesFor('hey', 2, false, false)).toBe('heyM')
    expect(linesFor('talk', 2, true, true)).toBe('chatC')
    expect(linesFor('police', 2, false, true)).toBe('policeM')
  })
  it('there are songs for both grounds', () => {
    expect(VOICES.chantRed!.length).toBe(VOICES.chantBlue!.length)
    expect(Math.min(...VOICES.chantRed!, ...VOICES.chantBlue!)).toBeGreaterThan(5)
  })
})
