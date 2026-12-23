import { expect, test } from 'vitest'
import { cityView, mapOffset, panView, zoomView } from './mapView'

test('the overview fits the complete grid, including an outlying river chunk and negative coordinates', () => {
  const chunks = [{ id: '-40_-34', cx: -40, cz: -34 }, { id: '12_31', cx: 12, cz: 31 }]
  const { cx, cz, scale } = cityView({ chunks, chunkSize: 250, stadiums: [] }, 900, 640)
  expect(cx).toBe(-3375)
  expect(cz).toBe(-250)
  expect(Math.abs(-10000 - cx) * scale).toBeLessThan(450)
  expect(Math.abs(3250 - cx) * scale).toBeLessThan(450)
  expect(Math.abs(8000 - cz) * scale).toBeCloseTo(320 * 0.93)
})

const index = {
  chunkSize: 250,
  chunks: [{ id: '-40_-34', cx: -40, cz: -34 }, { id: '12_31', cx: 12, cz: 31 }],
  stadiums: [],
}

test('fits a portrait viewport without distorting distances', () => {
  const fit = cityView(index, 570, 670)
  const edge = mapOffset(fit, -10000, -8500)
  expect(Math.abs(edge.x)).toBeLessThan(285)
  expect(Math.abs(edge.y)).toBeLessThan(335)
  const diagonal = mapOffset(fit, fit.cx + 250, fit.cz + 250)
  expect(diagonal.x).toBe(diagonal.y)
})

test('wheel zoom preserves the point under the cursor and drag follows the pointer', () => {
  const fit = cityView(index, 570, 670)
  const player = [-2876.4, 1029.5] as const
  const before = mapOffset(fit, ...player)
  const zoomed = zoomView(fit, fit, 2, before.x, before.y)
  const after = mapOffset(zoomed, ...player)
  expect(after.x).toBeCloseTo(before.x)
  expect(after.y).toBeCloseTo(before.y)
  const dragged = mapOffset(panView(zoomed, -96, 38), ...player)
  expect(dragged.x).toBeCloseTo(before.x - 96)
  expect(dragged.y).toBeCloseTo(before.y + 38)
})

test('centre zoom is bounded and zooming all the way out restores the whole city', () => {
  const fit = cityView(index, 900, 640)
  const zoomed = zoomView(fit, fit, 1000)
  expect(zoomed).toEqual({ ...fit, scale: fit.scale * 32 })
  expect(zoomView(panView(zoomed, 100, 50), fit, 1 / 32)).toEqual(fit)
})
