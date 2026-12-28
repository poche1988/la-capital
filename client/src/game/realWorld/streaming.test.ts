import { describe, expect, it } from 'vitest'
import { localSidewalk, stablePopulation } from './crowdTiles'
import { walks } from './pedestrianRoutes'
import { flightRange, hasDetail, registerDetail, subscribeDetail } from './flightRange'
import type { ChunkData } from './types'

describe('city streaming', () => {
  it('keeps the aerial fallback until the worker mesh mounts and restores it on unload', () => {
    const sequence: boolean[] = []
    const unsubscribe = subscribeDetail(() => sequence.push(hasDetail('-1_0')))
    expect(hasDetail('-1_0')).toBe(false)
    const unload = registerDetail('-1_0')
    unload()
    unsubscribe()
    expect(sequence).toEqual([true,false])
  })
  it('keeps crossing routes inside their tile, including negative coordinates', () => {
    const routes = walks([{ id:'street', kind:'residential', width:8, points:[-600,30,600,30] }],
      localSidewalk({cx:-1,cz:0}, () => true))
    expect(routes).toHaveLength(2)
    for (const [a,,b] of routes) {
      expect(a).toBeGreaterThanOrEqual(-250)
      expect(b).toBeLessThan(0)
    }
  })
  it('retains existing people when the surrounding street index changes', () => {
    const keep = stablePopulation<string>()
    const tile: ChunkData = {id:'0_0',cx:0,cz:0,buildings:[],trees:[],roads:[],areas:[]}
    const first = keep(tile, () => ['original'])
    expect(keep(tile, () => ['replacement'])).toBe(first)
    expect(keep({...tile}, () => ['reloaded'])).toEqual(['reloaded'])
  })
  it('opens the aerial horizon progressively beyond the full city diagonal', () => {
    expect(flightRange(0)).toBe(600)
    expect(flightRange(35)).toBeGreaterThan(2000)
    expect(flightRange(90)).toBeGreaterThan(flightRange(35))
    expect(flightRange(180)).toBeGreaterThan(Math.hypot(12000,16250))
    expect(flightRange(230)).toBe(flightRange(180))
  })
})
