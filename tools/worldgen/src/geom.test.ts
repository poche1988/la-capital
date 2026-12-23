import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boundToExtract, envelope, insideBoundary } from './boundary.ts'
import { clipRing, ringArea, simplify } from './geom.ts'
import { parseOsm, stitchRings, urbanFalloff, zoneLevels } from './osm.ts'

test('clipRing keeps the overlap of a square and a rectangle', () => {
  const clipped = clipRing([-5, -5, 5, -5, 5, 5, -5, 5], 0, 0, 10, 10)
  assert.equal(ringArea(clipped), 25)
  assert.deepEqual(clipRing([20, 20, 30, 20, 30, 30], 0, 0, 10, 10), [])
})

test('simplify drops collinear points', () => {
  assert.deepEqual(simplify([0, 0, 1, 0.01, 2, 0, 3, 0], 0.5), [0, 0, 3, 0])
})

test('envelope: semicircle avenue to the west, open river side to the east', () => {
  const arc: number[] = []
  for (let a = 90; a <= 270; a += 5) arc.push(Math.cos((a * Math.PI) / 180) * 1000, -Math.sin((a * Math.PI) / 180) * 1000)
  const b = envelope([arc], [0, 0])
  assert.ok(insideBoundary(b, -900, 0))
  assert.ok(!insideBoundary(b, -1200, 0))
  assert.ok(insideBoundary(b, 3000, 0)) // river side stays open
  assert.ok(!insideBoundary(b, 3000, -1500)) // beyond the avenue's northern end
  const bounded = boundToExtract(b, [-1200, 1500], [2000, -1500])
  assert.ok(insideBoundary(bounded, 1900, 900))
  assert.ok(!insideBoundary(bounded, 2100, 0))
  assert.ok(bounded.ring.every((v, i) => i % 2 === 0 ? v <= 2000 : Math.abs(v) <= 1080))
})

test('an empty motorway response cannot generate a city', () => {
  assert.throws(() => envelope([[]], [0, 0]), /Missing Circunvalación/)
})

test('stitchRings joins reversed pieces into one closed ring', () => {
  const p = (lat: number, lon: number) => ({ lat, lon })
  const rings = stitchRings([
    [p(0, 0), p(0, 1)],
    [p(1, 1), p(0, 1)],
    [p(1, 1), p(1, 0), p(0, 0)],
  ])
  assert.equal(rings.length, 1)
  assert.equal(rings[0]?.length, 5)
})

test('towers downtown, low houses in the barrios', () => {
  assert.equal(urbanFalloff(-830, -100), 0)
  assert.equal(urbanFalloff(-8000, 6000), 1)
  let downtown = 0
  let barrio = 0
  for (let i = 0; i < 200; i++) {
    downtown += zoneLevels(-830, -100, `w${i}`)
    barrio += zoneLevels(-8000, 6000, `w${i}`)
  }
  assert.ok(downtown / 200 > 4)
  assert.ok(barrio / 200 < 2)
})

test('motorways are flagged (no frontage), streets are not', () => {
  const w = parseOsm([
    { type: 'node', id: 1, lat: -32.95, lon: -60.66 },
    { type: 'node', id: 2, lat: -32.951, lon: -60.66 },
    { type: 'way', id: 10, nodes: [1, 2], tags: { highway: 'motorway' } },
    { type: 'way', id: 11, nodes: [1, 2], tags: { highway: 'residential' } },
  ])
  assert.equal(w.roads.find((r) => r.id === 'w10')?.motorway, true)
  assert.equal(w.roads.find((r) => r.id === 'w11')?.motorway, undefined)
})
