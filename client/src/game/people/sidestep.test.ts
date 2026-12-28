import { expect, it } from 'vitest'
import { newSidestep, SHOULDERS, STUMBLE, stepAside, TOPPLE } from './sidestep'

const still = { vx: 0, vz: 0 }

it('steps round somebody standing in the way, without touching them, and goes back to the route', () => {
  const s = newSidestep()
  let closest = 9
  for (let t = 0; t < 12; t += 1 / 60) {
    const z = -6 + 1.4 * t
    expect(stepAside(s, 0.05, z, 0, { x: 0, z: 0, ...still }, 1 / 60)).toBe(0)
    closest = Math.min(closest, Math.hypot(0.05 + s.x, z + s.z))
  }
  expect(closest).toBeGreaterThan(SHOULDERS - 0.01)
  expect(Math.hypot(s.x, s.z)).toBeLessThan(0.05)
})

it('never lets the player walk through anybody and reports how hard they were hit, once', () => {
  for (const [speed, limit] of [[5, STUMBLE], [7.2, TOPPLE]] as const) {
    const s = newSidestep()
    const hits: number[] = []
    for (let z = 5; z > -3; z -= speed / 60) {
      const hit = stepAside(s, 0, 0, Math.PI / 2, { x: 0, z, vx: 0, vz: -speed }, 1 / 60)
      if (hit) hits.push(hit)
      expect(Math.hypot(s.x, s.z - z)).toBeGreaterThan(SHOULDERS - 0.01)
      if (hits.length) break
    }
    expect(hits).toHaveLength(1)
    expect(hits[0]).toBeGreaterThan(limit)
  }
})

it('is stable at low frame rates', () => {
  const s = newSidestep()
  for (let i = 0; i < 200; i++) stepAside(s, 0, 0, 0, { x: 0.3, z: 1, ...still }, 0.1)
  expect(Math.hypot(s.x, s.z)).toBeLessThan(1.5)
})
