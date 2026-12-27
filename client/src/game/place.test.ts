import { expect, it } from 'vitest'
import { readPlace } from './place'

it('remembers a place and ignores damaged storage', () => {
  const p = { label: 'Mendoza 3456', x: -3852, z: -218 }
  expect(readPlace(JSON.stringify(p))).toEqual(p)
  for (const bad of [null, '', '{', 'null', '{"label":"x"}', '{"label":"x","x":null,"z":1}', '[]']) expect(readPlace(bad)).toBeNull()
})
