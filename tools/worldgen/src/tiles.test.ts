import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bboxText, downloadPairs, quadrants, tilePlan, type Box } from './tiles.ts'

const box: Box = [-32.885, -60.655, -32.865, -60.635]
const children = quadrants(box)

test('a new or fully cached tile needs no subdivision', () => {
  for (const hit of [true, false]) assert.deepEqual(tilePlan(box, () => hit), [{ box, depth: 0 }])
})

test('resume a split tile without requesting its parent or losing missing children', () => {
  const cached = new Set(children.slice(0, 3).map(bboxText))
  const hit = (b: Box) => cached.has(bboxText(b))
  const plan = tilePlan(box, hit)
  assert.deepEqual(plan.map((t) => t.box), children)
  assert.equal(plan.filter((t) => !hit(t.box)).length, 1)
  for (const child of quadrants(children[3]!)) cached.add(bboxText(child))
  const complete = tilePlan(box, hit)
  assert.deepEqual(complete.map((t) => t.depth), [1, 1, 1, 2, 2, 2, 2])
  assert.ok(complete.every((t) => hit(t.box)))
})

test('two slots preserve input order when a download is slow', async () => {
  let active = 0
  let peak = 0
  const result = await downloadPairs([10, 1, 2, 1], async (delay, i) => {
    peak = Math.max(peak, ++active)
    await new Promise((r) => setTimeout(r, delay))
    active--
    return i
  })
  assert.equal(peak, 2)
  assert.deepEqual(result, [0, 1, 2, 3])
})
