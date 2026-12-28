import { describe, expect, it } from 'vitest'
import type { ChunkRoad } from '../realWorld/types'
import { buildGraph, chooseExit, extendTrip, forget, middle, placesOn, startTrip, wrap, type Exit } from './roadGraph'
import { buildPath } from './pathFollow'
import { createCar } from './dynamics'
import { follow, newDriver, paceFor, pedal, progress, steerAlong, turnAhead } from './driver'
import { VEHICLES } from './kinds'
import { crossingOf, gapTo, lookAhead, newAhead, pathPose, yields } from './traffic'

const road = (id: string, points: number[], kind: ChunkRoad['kind'] = 'residential', width = 8): ChunkRoad => ({ id, kind, width, points })

/** Blocks of 100 m: `n` streets each way, joined at every corner. */
function grid(n = 4): ChunkRoad[] {
  const roads: ChunkRoad[] = []
  for (let i = 0; i < n; i++) {
    const [h, v]: [number[], number[]] = [[], []]
    for (let j = 0; j < n; j++) {
      h.push(j * 100, i * 100)
      v.push(i * 100, j * 100)
    }
    roads.push(road('h' + i, h), road('v' + i, v))
  }
  return roads
}
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('street network', () => {
  it('cuts the streets at their crossings and joins them there', () => {
    const g = buildGraph(grid(3))
    expect(g.streets).toHaveLength(12)
    expect(g.exits.map((e) => e.length).sort()).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 4])
    // The same road comes in every sector it touches.
    expect(buildGraph([...grid(3), ...grid(3)]).streets).toHaveLength(12)
  })
  it('keeps the heights of a ramp, and its direction', () => {
    const { streets } = buildGraph([{ ...road('r', [0, 0, 100, 0, 200, 0]), heights: [0, 6, 6], forward: true }, road('x', [200, 0, 300, 0])])
    const ramp = streets.find((s) => s.id.startsWith('r'))!
    expect(ramp.oneWay).toBe(1)
    expect(middle(ramp, 1, 50).y).toBeCloseTo(3)
    expect(middle(streets.find((s) => s.id.startsWith('x'))!, 1, 50).y).toBe(0)
  })
  it('leaves footpaths and service roads out', () => {
    expect(buildGraph([road('a', [0, 0, 50, 0], 'footway'), road('b', [0, 0, 0, 50], 'service')]).streets).toHaveLength(0)
  })
  it('sends the two halves of an avenue opposite ways, each with the other on its left', () => {
    // Heading +z the left is +x, so the half at x = 0 goes +z and the one at x = 12 goes -z.
    const [a, b] = buildGraph([road('a', [0, 0, 0, 200], 'primary', 11), road('b', [12, 0, 12, 200], 'primary', 11)]).streets
    expect([a!.oneWay, b!.oneWay]).toEqual([1, -1])
    expect(buildGraph([road('a', [0, 0, 0, 200], 'primary', 11)]).streets[0]!.oneWay).toBe(0)
  })
})

describe('driving through the streets', () => {
  const g = buildGraph(grid())
  const start: Exit = { street: g.byId.get('h1:0')!, dir: 1 }

  it('never turns back, never leaves the street and never stops while there is a way on', () => {
    for (let seed = 1; seed < 30; seed++) {
      const t = startTrip(g, start, 10)
      extendTrip(g, t, 1500, seeded(seed))
      expect(t.ended).toBe(false)
      for (let d = 0; d < t.length; d += 1) {
        const p = pathPose(t, d)
        const off = Math.min(Math.abs(p.x - Math.round(p.x / 100) * 100), Math.abs(p.z - Math.round(p.z / 100) * 100))
        expect(off).toBeLessThan(6)
        // Half a turn within 25 m would be a U-turn.
        expect(Math.abs(wrap(pathPose(t, Math.min(t.length, d + 25)).yaw - p.yaw))).toBeLessThan(2.4)
        expect(Math.abs(wrap(pathPose(t, d + 0.5).yaw - p.yaw))).toBeLessThan(0.4)
      }
    }
  })
  it('keeps to the right-hand lane', () => {
    const t = startTrip(g, start, 10)
    extendTrip(g, t, 40, () => 0)
    // Along +x the right is +z.
    expect(pathPose(t, 20).z).toBeCloseTo(102)
  })
  it('stops at the end of a dead end instead of turning round', () => {
    const lone = buildGraph([road('a', [0, 0, 0, 80])])
    const t = startTrip(lone, { street: lone.streets[0]!, dir: 1 }, 10)
    extendTrip(lone, t, 500)
    expect(t.ended).toBe(true)
    expect(pathPose(t, t.length).z).toBeLessThan(80)
  })
  it('goes on in a newer network when more sectors arrive', () => {
    const small = buildGraph([road('a', [0, 0, 0, 80])])
    const t = startTrip(small, { street: small.streets[0]!, dir: 1 }, 10)
    const more = buildGraph([road('a', [0, 0, 0, 80]), road('b', [0, 80, 100, 80, 200, 80])])
    extendTrip(more, t, 150)
    expect(t.graph).toBe(more)
    expect(t.length).toBeGreaterThan(150)
  })
  it('forgets the way behind without moving the car', () => {
    const t = startTrip(g, start, 10)
    extendTrip(g, t, 400, seeded(3))
    const before = pathPose(t, 200)
    forget(t, 200)
    expect(t.cum[0]).toBeGreaterThan(100)
    expect(pathPose(t, 200)).toEqual(before)
  })
  it('heads for a goal', () => {
    const from: Exit = { street: g.byId.get('h1:0')!, dir: 1 }
    const next = chooseExit(g, from, 0.5, { x: 100, z: 300 })!
    expect(middle(next.street, next.dir, next.street.length).z).toBeCloseTo(200)
  })
  it('offers places only within the ring asked for', () => {
    const places = [...placesOn(g, 150, 150, 60, 120)]
    expect(places.length).toBeGreaterThan(10)
    for (const p of places) expect(Math.hypot(p.x - 150, p.z - 150)).toBeGreaterThan(55)
  })
})

describe('traffic manners', () => {
  const g = buildGraph(grid())
  const trip = (id: string, dir: 1 | -1, distance = 0) => {
    const t = startTrip(g, { street: g.byId.get(id)!, dir }, distance)
    extendTrip(g, t, 150, () => 0)
    return t
  }
  it('sees what is in its way round a corner, not what is beside it', () => {
    const t = trip('h1:0', 1)
    const p = pathPose(t, 20)
    const a = lookAhead(newAhead(), t, 5)
    expect(Math.abs(gapTo(a, 5, p, 1.9) - 15)).toBeLessThan(0.5)
    expect(gapTo(a, 5, { x: p.x, z: p.z - 4 }, 1.9)).toBe(Infinity)
  })
  it('slows down for a corner', () => {
    const lone = buildGraph([road('a', [0, 0, 0, 80]), road('b', [0, 80, 100, 80])])
    const t = startTrip(lone, { street: lone.byId.get('a:0')!, dir: 1 }, 0)
    extendTrip(lone, t, 120)
    const d = newDriver(1)
    expect(paceFor(lookAhead(newAhead(), t, 20), 20, 10, d)).toBe(10)
    const near = paceFor(lookAhead(newAhead(), t, 72), 72, 10, d)
    expect(near).toBeLessThan(6.5)
    expect(near).toBeGreaterThan(3)
    expect(turnAhead(lookAhead(newAhead(), t, 62))).toBe(1)
    expect(turnAhead(lookAhead(newAhead(), t, 10))).toBe(0)
  })
  it('one of two crossing cars waits, never both', () => {
    const [a, b] = [[80, 102, 160, 102], [98, 85, 98, 160]].map((way) => lookAhead(newAhead(), buildPath(way), 0))
    const mine = crossingOf(a!, b!)!
    const theirs = crossingOf(b!, a!)!
    expect(mine).not.toBeNull()
    expect(yields(mine, 1, 2)).not.toBe(yields(theirs, 2, 1))
    // The one going south has the other on the right (it goes east), so it waits.
    expect(yields(theirs, 2, 1)).toBe(true)
  })
})

describe('a neighbourhood full of traffic', () => {
  it('keeps flowing without cars going through each other', () => {
    const g = buildGraph(grid(5))
    const roll = seeded(11)
    const cars = Array.from({ length: 24 }, (_, id) => {
      const s = g.streets[(id * 7) % g.streets.length]!
      const t = startTrip(g, { street: s, dir: id % 2 ? 1 : -1 }, 20 + (id % 3) * 15)
      extendTrip(g, t, 90, roll)
      const p = pathPose(t, 0)
      return { id, t, d: 0, x: p.x, z: p.z, s: createCar(p.yaw), mind: newDriver(id), spec: VEHICLES[(['gol', 'hilux', 'moto110'] as const)[id % 3]!], waited: 0, far: 0, off: 0, ahead: newAhead() }
    })
    let hits = 0
    const dt = 1 / 20
    for (let step = 0; step < 20 * 120; step++) {
      for (const c of cars) {
        if (c.t.length - c.d < 60) extendTrip(g, c.t, c.d + 90, roll)
        const ahead = lookAhead(c.ahead, c.t, c.d)
        let ask = follow(c.mind, c.s.speed, paceFor(ahead, c.d, 10 * c.mind.pace, c.mind), Infinity, 0)
        let gives = false
        for (const o of cars) {
          if (o === c) continue
          ask = Math.min(ask, follow(c.mind, c.s.speed, 10, gapTo(ahead, c.d, o, 1.9) - 4, o.s.speed * Math.max(0, Math.cos(o.s.yaw - c.s.yaw))))
          const x = c.waited < 0 ? null : crossingOf(ahead, lookAhead(o.ahead, o.t, o.d))
          if (x && (o.waited < 0 || yields(x, c.id, o.id)) && x.mine > 2) {
            gives = true
            ask = Math.min(ask, follow(c.mind, c.s.speed, 10, x.mine - 3, 0))
          }
          if (o.id > c.id && Math.hypot(o.x - c.x, o.z - c.z) < 1.7) hits++
        }
        if (c.waited < 0) c.waited = Math.min(0, c.waited + dt)
        else c.waited = gives && c.s.speed < 0.4 ? c.waited + dt : 0
        if (c.waited > 5) c.waited = -3
        pedal(c.s, c.mind, ask, dt)
        const next = steerAlong(c, c.s, c.mind, c.spec, c.t, c.d, 0, dt)
        ;[c.x, c.z, c.s.yaw] = [next.x, next.z, next.yaw]
        const step = progress(c.t, c.d, c.x, c.z, c.s.speed, dt)
        c.d += step
        c.far += step
        const p = pathPose(c.t, c.d)
        c.off = Math.max(c.off, Math.abs((c.x - p.x) * Math.cos(p.yaw) - (c.z - p.z) * Math.sin(p.yaw)))
      }
    }
    const travelled = cars.map((c) => Math.round(c.far))
    expect(Math.min(...travelled), travelled.join(' ')).toBeGreaterThan(250)
    expect(hits).toBeLessThan(40)
    // Their own steering keeps them in the lane, corners included.
    expect(Math.max(...cars.map((c) => c.off)), cars.map((c) => c.off.toFixed(1)).join(' ')).toBeLessThan(1.6)
  }, 30000)
})
