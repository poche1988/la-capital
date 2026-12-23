import { expect, test } from 'vitest'
import { createChunkTimings } from './chunkTimings'

test('reports only the last 25 valid mesh build durations', () => {
  const samples = createChunkTimings()
  expect(samples.average()).toBeNull()
  samples.record(0)
  samples.record(2.5)
  expect(samples.average()).toBe(1.25)
  for (let n = 1; n <= 25; n++) samples.record(n)
  samples.record(NaN)
  samples.record(-1)
  expect(samples.average()).toBe(13)
})
