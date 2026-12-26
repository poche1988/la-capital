import { describe, expect, it } from 'vitest'
import { startingHero, useCast } from './cast'

describe('startingHero', () => {
  it('asks for a character on a first visit and preselects the last one afterwards', () => {
    expect(startingHero(null, null, null)).toEqual({ id: 'logo', chosen: false })
    expect(startingHero(null, null, 'chori')).toEqual({ id: 'chori', chosen: false })
  })
  it('skips the selector on a reload of the tab and with a link, and ignores unknown names', () => {
    expect(startingHero(null, 'chori', 'logo')).toEqual({ id: 'chori', chosen: true })
    expect(startingHero('logo', 'chori', 'chori')).toEqual({ id: 'logo', chosen: true })
    expect(startingHero('nadie', null, null)).toEqual({ id: 'logo', chosen: false })
  })
})

it('takes the shirt off and puts it back on', () => {
  const before = useCast.getState().bare
  useCast.getState().toggleShirt()
  expect(useCast.getState().bare).toBe(!before)
  useCast.getState().toggleShirt()
  expect(useCast.getState().bare).toBe(before)
})
