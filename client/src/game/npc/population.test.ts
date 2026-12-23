import { describe, expect, it } from 'vitest'
import { DEFAULT_POPULATION, planPopulation, populationCounts, type PopulationAnchors } from './population'

const anchors: PopulationAnchors = {
  stadiums: { fiebre: { x: -500, z: 0 }, guerreros: { x: 500, z: 0 } },
  neighbourhoods: [{ x: 0, z: 0 }, { x: 0, z: 300 }, { x: 200, z: -200 }],
  neighbourhoodRadius: 80,
}

describe('npc population', () => {
  it('makes only 20% of the population fans, split evenly between clubs', () => {
    const c = populationCounts(1000, DEFAULT_POPULATION)
    expect(c.neutral).toBe(800)
    expect(c.perClub).toBe(100)
    expect(c.stadium + c.roaming).toBe(100)
  })

  it('always produces exactly the requested total, including odd numbers', () => {
    for (const total of [0, 1, 7, 99, 1001]) expect(planPopulation(1, total, anchors)).toHaveLength(total)
  })

  it('dresses 80% of the city as ordinary citizens', () => {
    const npcs = planPopulation(3, 5000, anchors)
    const citizens = npcs.filter((n) => n.faction === 'neutral')
    expect(citizens.length / npcs.length).toBeCloseTo(0.8, 2)
    expect(citizens.every((n) => n.role === 'civilian')).toBe(true)
    expect(npcs.filter((n) => n.faction === 'fiebre').length).toBe(npcs.filter((n) => n.faction === 'guerreros').length)
  })

  it('makes fans barras by default and civilians when hooliganShare is 0', () => {
    expect(planPopulation(3, 500, anchors).filter((n) => n.faction !== 'neutral').every((n) => n.role === 'barra')).toBe(true)
    const calm = planPopulation(3, 500, anchors, { ...DEFAULT_POPULATION, hooliganShare: 0 })
    expect(calm.every((n) => n.role === 'civilian')).toBe(true)
  })

  it('puts half of each club near its own stadium', () => {
    const npcs = planPopulation(5, 1000, anchors)
    for (const club of ['fiebre', 'guerreros'] as const) {
      const members = npcs.filter((n) => n.faction === club)
      const atStadium = members.filter((n) => n.home === 'stadium')
      expect(atStadium.length / members.length).toBeCloseTo(0.5, 1)
      const s = anchors.stadiums[club]
      for (const n of atStadium) expect(Math.hypot(n.x - s.x, n.z - s.z)).toBeLessThanOrEqual(DEFAULT_POPULATION.stadiumRadius + 1e-6)
    }
  })

  it('is deterministic per seed and has unique ids', () => {
    const a = planPopulation(9, 200, anchors)
    expect(planPopulation(9, 200, anchors)).toEqual(a)
    expect(new Set(a.map((n) => n.id)).size).toBe(a.length)
  })
})
