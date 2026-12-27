import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ORIGIN } from './project.ts'
import { KERB } from '../../../client/src/world/streets.ts'
import { buildStreets, type Line } from './streets.ts'

const roads = new Map<string, Line>([
  ['w1', { id: 'w1', kind: 'residential', width: 8, points: [-100, 0, 100, 0] }],
  ['w2', { id: 'w2', kind: 'primary', width: 20, points: [0, 50, 100, 50], motorway: true }],
  ['w3', { id: 'w3', kind: 'footway', width: 3, points: [0, 80, 100, 80] }],
])
const way = (id: number, name: string, highway = 'residential') => ({ id, tags: { name, highway } })
// About 11 m north of the origin.
const house = (n: string, lat = ORIGIN.lat + 0.0001) => ({ lat, lon: ORIGIN.lon, tags: { 'addr:street': 'Mendoza', 'addr:housenumber': n } })

test('keeps streets of the map; not motorways, cycle lanes or streets outside it', () => {
  const out = buildStreets([way(1, 'Mendoza'), way(2, 'Circunvalación'), way(3, 'Bicisenda', 'cycleway'), way(9, 'Lejana')], [], roads)
  assert.deepEqual(out.map((s) => s.n), ['Mendoza'])
})

test('puts a house number on the sidewalk in front of the house', () => {
  const [s] = buildStreets([way(1, 'Mendoza')], [house('500')], roads)
  assert.deepEqual(s!.h, [500, 0, Math.round(-(4 + KERB))])
})

test('skips "bis" numbers, nonsense and addresses far from their street', () => {
  const [s] = buildStreets([way(1, 'Mendoza')], [house('10 bis'), house('s/n'), house('20', ORIGIN.lat + 0.01)], roads)
  assert.deepEqual(s!.h, [])
})
