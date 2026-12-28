import { expect, it } from 'vitest'
import { KIT } from '../player/clubKit'
import { CITIZENS, dice, lookOf } from './looks'

it('gives the same person the same face and clothes every time', () => {
  expect(lookOf('3_4#12')).toEqual(lookOf('3_4#12'))
  expect(lookOf('3_4#12')).not.toEqual(lookOf('3_4#13'))
})

it('uses the whole cast and respects who was asked for', () => {
  const seen = new Set<number>()
  for (let i = 0; i < 600; i++) {
    const female = i % 2 === 0
    const { who } = lookOf('p' + i, { female })
    expect(CITIZENS[who]!.female).toBe(female)
    seen.add(who)
  }
  expect(seen.size).toBe(CITIZENS.length)
})

it('puts club shirts only on those whose top can be one', () => {
  for (let i = 0; i < 200; i++) for (const top of [KIT.fiebre.shirt, KIT.guerreros.hood]) expect(CITIZENS[lookOf('f' + i, { top }).who]!.dyed).toBe(true)
})

it('rolls evenly', () => {
  const rolls = Array.from({ length: 4000 }, (_, i) => dice('w#' + i, 3))
  expect(rolls.reduce((a, b) => a + b) / rolls.length).toBeCloseTo(0.5, 1)
  expect(Math.min(...rolls)).toBeLessThan(0.01)
  expect(Math.max(...rolls)).toBeGreaterThan(0.99)
})
