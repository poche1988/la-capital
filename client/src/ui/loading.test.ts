import { describe, expect, it } from 'vitest'
import { loadProgress, SETTLED_FRAMES, type LoadSample } from './loading'

const start: LoadSample = { hasMap: false, hasSpawn: false, arrived: true, filesLoaded: 0, filesTotal: 0, sectorsBuilt: 0, sectorsAsked: 0, shadersReady: 0, shadersTotal: 0, frames: 0 }

describe('loadProgress', () => {
  it('only grows through the stages of a normal start', () => {
    const steps: LoadSample[] = [
      start,
      { ...start, hasMap: true },
      { ...start, hasMap: true, hasSpawn: true },
      { ...start, hasMap: true, hasSpawn: true, filesLoaded: 5, filesTotal: 10 },
      { ...start, hasMap: true, hasSpawn: true, filesLoaded: 10, filesTotal: 10, sectorsBuilt: 9, sectorsAsked: 25 },
      { ...start, hasMap: true, hasSpawn: true, filesLoaded: 10, filesTotal: 10, sectorsBuilt: 25, sectorsAsked: 25 },
      { ...start, hasMap: true, hasSpawn: true, filesLoaded: 10, filesTotal: 10, sectorsBuilt: 25, sectorsAsked: 25, shadersReady: 20, shadersTotal: 60 },
      { ...start, hasMap: true, hasSpawn: true, filesLoaded: 10, filesTotal: 10, sectorsBuilt: 25, sectorsAsked: 25, shadersReady: 60, shadersTotal: 60, frames: SETTLED_FRAMES },
    ]
    const values = steps.map((s) => loadProgress(s).value)
    expect(values).toEqual([...values].sort((a, b) => a - b))
    expect(steps.map((s) => loadProgress(s).done)).toEqual([false, false, false, false, false, false, false, true])
    expect(values.at(-1)).toBeCloseTo(1)
  })
  it('waits for the sectors of a place chosen after the city had loaded', () => {
    const loaded = { ...start, hasMap: true, hasSpawn: true, filesLoaded: 10, filesTotal: 10, sectorsBuilt: 25, sectorsAsked: 25, frames: 99 }
    expect(loadProgress(loaded).done).toBe(true)
    expect(loadProgress({ ...loaded, arrived: false }).done).toBe(false)
  })
  it('is never done before the first sector was asked for', () => {
    expect(loadProgress({ ...start, hasMap: true, hasSpawn: true, frames: 99 }).done).toBe(false)
  })
})
