import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHUNK_SIZE, chunkOf, chunkWorld } from './chunks.ts'
import { parseOsm, polygonArea, type OsmElement } from './osm.ts'
import { ORIGIN, project, unproject } from './project.ts'

test('origin projects to (0,0) and round-trips', () => {
  const [x, z] = project(ORIGIN)
  assert.equal(x, 0)
  assert.equal(z, 0)
  const [px, pz] = project({ lat: -32.96, lon: -60.66 })
  const back = unproject(px, pz)
  assert.ok(Math.abs(back.lat + 32.96) < 1e-9 && Math.abs(back.lon + 60.66) < 1e-9)
})

test('north is -z and east is +x; 0.01 degrees of latitude is about 1.11 km', () => {
  const [, zNorth] = project({ lat: ORIGIN.lat + 0.01, lon: ORIGIN.lon })
  assert.ok(zNorth < 0 && Math.abs(zNorth + 1109.08) < 1)
  const [xEast] = project({ lat: ORIGIN.lat, lon: ORIGIN.lon + 0.01 })
  assert.ok(xEast > 0)
})

test('polygon area', () => {
  assert.equal(polygonArea([0, 0, 10, 0, 10, 5, 0, 5]), 50)
})

const sample: OsmElement[] = [
  { type: 'node', id: 1, lat: ORIGIN.lat, lon: ORIGIN.lon },
  { type: 'node', id: 2, lat: ORIGIN.lat, lon: ORIGIN.lon + 0.0002 },
  { type: 'node', id: 3, lat: ORIGIN.lat - 0.0002, lon: ORIGIN.lon + 0.0002 },
  { type: 'node', id: 4, lat: ORIGIN.lat - 0.0002, lon: ORIGIN.lon },
  { type: 'node', id: 5, lat: ORIGIN.lat, lon: ORIGIN.lon + 0.01 },
  { type: 'way', id: 10, nodes: [1, 2, 3, 4, 1], tags: { building: 'yes', 'building:levels': '3' } },
  { type: 'way', id: 11, nodes: [1, 5], tags: { highway: 'residential' } },
  { type: 'way', id: 12, nodes: [1, 2, 3, 4, 1], tags: { leisure: 'stadium', name: 'Test Stadium' } },
  { type: 'way', id: 13, nodes: [1, 99], tags: { building: 'yes' } },
]

test('parses buildings, roads and stadiums; skips ways with missing nodes', () => {
  const w = parseOsm(sample)
  assert.equal(w.buildings.length, 1)
  assert.equal(w.buildings[0]?.height, 9.6)
  assert.equal(w.buildings[0]?.footprint.length, 8)
  assert.equal(w.roads.length, 1)
  assert.equal(w.roads[0]?.kind, 'residential')
  assert.equal(w.landmarks.length, 1)
})

test('chunks: building in one chunk, long road copied into every chunk it crosses', () => {
  const chunks = chunkWorld(parseOsm(sample))
  assert.deepEqual(chunkOf(10, -10), [0, -1])
  const withRoad = [...chunks.values()].filter((c) => c.roads.length > 0)
  assert.ok(withRoad.length >= Math.floor(1000 / CHUNK_SIZE))
  assert.equal([...chunks.values()].reduce((n, c) => n + c.buildings.length, 0), 1)
})

test('parses parks, water and tagged trees; areas are copied into every overlapped chunk', () => {
  const els: OsmElement[] = [
    { type: 'node', id: 1, lat: ORIGIN.lat, lon: ORIGIN.lon },
    { type: 'node', id: 2, lat: ORIGIN.lat, lon: ORIGIN.lon + 0.01 },
    { type: 'node', id: 3, lat: ORIGIN.lat - 0.01, lon: ORIGIN.lon + 0.01 },
    { type: 'node', id: 4, lat: ORIGIN.lat - 0.01, lon: ORIGIN.lon },
    { type: 'node', id: 5, lat: ORIGIN.lat - 0.001, lon: ORIGIN.lon + 0.001, tags: { natural: 'tree' } },
    { type: 'way', id: 20, nodes: [1, 2, 3, 4, 1], tags: { leisure: 'park', name: 'Parque X' } },
    { type: 'way', id: 21, nodes: [1, 2, 3, 4, 1], tags: { natural: 'water' } },
  ]
  const w = parseOsm(els)
  assert.deepEqual(w.areas.map((a) => a.kind), ['park', 'water'])
  assert.equal(w.trees.length, 1)
  const chunks = [...chunkWorld(w).values()]
  const pieces = chunks.flatMap((c) => c.areas.filter((a) => a.id.startsWith('w20@')))
  assert.ok(pieces.length >= 16)
  assert.ok(Math.abs(pieces.reduce((s, a) => s + polygonArea(a.ring), 0) - polygonArea(w.areas[0]?.ring ?? [])) < 50)
  assert.equal(chunks.reduce((n, c) => n + c.trees.length, 0), 1)
})
