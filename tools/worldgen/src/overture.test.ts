import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeOverture, TriangleIndex, type ChunkIn, type OvertureFeature } from './overture.ts'
import { unproject } from './project.ts'

/** A square footprint centred on world (x, z), side s metres, as a GeoJSON polygon in lon/lat. */
function square(id: string, x: number, z: number, s: number, extra: Partial<OvertureFeature> = {}): OvertureFeature {
  const corners = [[x - s / 2, z - s / 2], [x + s / 2, z - s / 2], [x + s / 2, z + s / 2], [x - s / 2, z + s / 2], [x - s / 2, z - s / 2]]
  const ring = corners.map(([px, pz]) => {
    const p = unproject(px ?? 0, pz ?? 0)
    return [p.lon, p.lat]
  })
  return { id, geometry: { type: 'Polygon', coordinates: [ring] }, height: null, num_floors: null, class: null, sources: ['Microsoft ML Buildings'], ...extra }
}

function world(): Map<string, ChunkIn> {
  const chunk: ChunkIn = {
    id: '0_0',
    cx: 0,
    cz: 0,
    buildings: [{ id: 'w1', footprint: [10, 10, 30, 10, 30, 30, 10, 30], height: 9.6, kind: 'house' }],
    roads: [{ kind: 'residential', width: 8, points: [0, 100, 250, 100] }],
    areas: [{ kind: 'park', ring: [150, 150, 240, 150, 240, 240, 150, 240] }],
  }
  return new Map([[chunk.id, chunk]])
}

test('adds real footprints OSM lacks and keeps OSM as the primary source', () => {
  const chunks = world()
  const stats = mergeOverture(chunks, [
    square('dup', 20, 20, 18), // the OSM house again
    square('new', 60, 40, 12, { height: 22.4 }),
    square('floors', 60, 70, 12, { num_floors: 3 }),
    square('guess', 90, 40, 10),
    square('street', 120, 100, 9), // on the road ribbon
    square('park', 200, 200, 10), // machine-detected inside a park
    square('osmPark', 200, 170, 8, { sources: ['OpenStreetMap'] }), // a mapped kiosk inside the park stays
    square('tiny', 40, 60, 2),
  ], '2026-12-16.0')
  const byId = new Map(chunks.get('0_0')!.buildings.map((b) => [b.id.slice(2, 8), b]))
  assert.equal(stats.duplicate, 1)
  assert.equal(stats.onStreet, 1)
  assert.equal(stats.inOpenSpace, 1)
  assert.equal(stats.tooSmall, 1)
  assert.equal(stats.added, 4)
  assert.equal(byId.get('new')?.height, 22.4)
  assert.equal(byId.get('new')?.est, undefined)
  assert.equal(byId.get('floors')?.height, 9.6)
  assert.equal(byId.get('guess')?.est, 1)
  assert.equal(byId.get('guess')?.src, 'ov')
  assert.ok(byId.get('osmPar'))
  assert.equal(chunks.get('0_0')!.overture, '2026-12-16.0')
})

test('keeps footprints off hand-built open ground and skipped chunks', () => {
  const open = new TriangleIndex()
  open.addAll([40, 120, 100, 120, 40, 180])
  const chunks = world()
  const stats = mergeOverture(chunks, [square('lawn', 55, 135, 8), square('beside', 60, 40, 10)], 'r', { open: (x, z) => open.covers(x, z) })
  assert.equal(stats.inOpenSpace, 1)
  assert.equal(stats.added, 1)
  const skipped = world()
  assert.equal(mergeOverture(skipped, [square('beside', 60, 40, 10)], 'r', { skip: new Set(['0_0']) }).outside, 1)
  assert.equal(skipped.get('0_0')!.overture, undefined)
})
