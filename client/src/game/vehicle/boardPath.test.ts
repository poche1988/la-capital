import { describe, expect, it } from 'vitest'
import { boardingSpots, crosses, doorHandle, DOOR_SWING, waysAround, type Spot } from './boardPath'
import { VEHICLES } from './kinds'

const kinds = Object.values(VEHICLES)

describe('walking to the door', () => {
  it('sees whether a line goes through the car', () => {
    expect(crosses([-3, 0], [3, 0], 1, 2)).toBe(true)
    expect(crosses([-3, 3], [3, 3], 1, 2)).toBe(false)
    expect(crosses([1.5, -5], [1.5, 5], 1, 2)).toBe(false)
    expect(crosses([3, 0], [1.2, 0], 1, 2)).toBe(false)
  })

  it('never goes through the bodywork, wherever the player starts', () => {
    for (const spec of kinds) {
      const to = boardingSpots(spec).handle
      const [w, l] = [spec.collider.halfExtents[0], spec.collider.halfExtents[2]]
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const from: Spot = [Math.sin(a) * (l + 1), Math.cos(a) * (l + 1)]
        const paths = waysAround(from, to, w, l)
        expect(paths.length).toBeGreaterThan(0)
        for (const path of paths) for (let k = 1; k < path.length; k++) expect(crosses(path[k - 1]!, path[k]!, w, l)).toBe(false)
      }
    }
  })

  it('goes straight when nothing is in the way and round when the car is', () => {
    expect(waysAround([3, 0], [1.4, 0], 0.9, 2)[0]).toHaveLength(2)
    expect(waysAround([-3, 0], [1.4, 0], 0.9, 2)[0]!.length).toBeGreaterThan(2)
  })
})

describe('places at the door', () => {
  const cars = kinds.filter((s) => s.body !== 'moto')

  it('waits outside the sweep of the door', () => {
    for (const spec of cars) {
      const { handle } = boardingSpots(spec)
      const { side, front, length } = spec.door
      // Distance from the hinge to the feet against the length of the door, at any angle of the swing.
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10) * DOOR_SWING
        const tip = [side + Math.sin(a) * length, front - Math.cos(a) * length]
        expect(Math.hypot(handle[0] - tip[0]!, handle[1] - tip[1]!)).toBeGreaterThan(0.15)
      }
    }
  })

  it('sits down through the doorway, from the outside in', () => {
    for (const spec of cars) {
      const s = boardingSpots(spec)
      expect(s.doorway[0]).toBeGreaterThan(spec.door.side)
      expect(s.edge[0]).toBeGreaterThan(s.hips[0])
      expect(s.edge[1]).toBeGreaterThan(spec.door.front - spec.door.length)
      expect(s.edge[1]).toBeLessThan(spec.door.front)
    }
  })

  it('moves the handle out and forward as the door opens', () => {
    for (const spec of cars) {
      const [closed, open] = [doorHandle(spec, 0), doorHandle(spec, 1)]
      expect(closed[0]).toBeCloseTo(spec.door.side)
      expect(open[0]).toBeGreaterThan(closed[0] + 0.5)
      expect(open[2]).toBeGreaterThan(closed[2])
    }
  })
})
