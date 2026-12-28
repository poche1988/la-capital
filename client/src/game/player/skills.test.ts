import { describe, expect, it } from 'vitest'
import { body, lungSeconds, parseSaved, practise, run, runSeconds, skill } from './skills'

describe('skills', () => {
  it('survive a round trip and ignore nonsense', () => {
    expect(parseSaved('{"skills":{"lung":250},"record":{"jumps":3}}')).toMatchObject({ skills: { lung: 250, bike: 0 }, record: { jumps: 3 } })
    expect(parseSaved('{"skills":{"lung":99999,"bike":"x","driving":-4}}').skills).toEqual({ lung: 1000, bike: 0, driving: 0, stamina: 0 })
    expect(parseSaved('no json').skills.lung).toBe(0)
    expect(parseSaved(null).record.jumps).toBe(0)
  })
  it('running empties the stamina, which has to come back before running again', () => {
    Object.assign(body, { stamina: 1, spent: false })
    let t = 0
    while (run(true, 0.1) && t < 100) t += 0.1
    expect(t).toBeGreaterThan(14)
    expect(run(true, 0.1)).toBe(false)
    for (let i = 0; i < 40; i++) run(false, 0.1)
    expect(run(true, 0.1)).toBe(true)
  })
  it('practice makes better', () => {
    const [air, legs] = [lungSeconds(), runSeconds()]
    practise('lung', 60)
    expect(skill('lung')).toBeCloseTo(0.05)
    expect(lungSeconds()).toBeGreaterThan(air)
    practise('stamina', 300)
    expect(runSeconds()).toBeGreaterThan(legs)
  })
})
