import { existsSync } from 'node:fs'
import { expect, it } from 'vitest'
import { startPoint } from '../game/place'
import { HEROES } from '../game/player/cast'
import { FIRST_FILES, sectorsAround } from './warmup'

it('only downloads files that exist, once each', () => {
  const all = [...FIRST_FILES, ...HEROES.map((h) => `people/${h.id}.glb`)]
  expect(all.filter((f) => !existsSync(`public/${f}`))).toEqual([])
  expect(new Set(all).size).toBe(all.length)
})

it('asks for the sectors around the player, starting with their own', () => {
  const ids = sectorsAround(-10, 260, 250)
  expect(ids).toHaveLength(25)
  expect(ids[0]).toBe('-1_1')
  expect(ids).toContain('-3_3')
})

it('starts at the chosen place, or beside the stadium', () => {
  const index = { stadiums: [{ id: 'w462624889', x: 100, z: 50 }] } as never
  expect(startPoint(index, null)).toEqual({ x: 100, z: 140 })
  expect(startPoint(index, { label: 'Centro', x: 5, z: 6 })).toEqual({ x: 5, z: 6 })
})
