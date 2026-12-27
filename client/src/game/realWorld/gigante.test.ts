import { describe, expect, it } from 'vitest'
import { ATLAS, buildGigante, planOf, seatColors, seatSpots, STANDS, STRIPS, THIRD, THIRD_FLOOR, type Lettering } from './gigante'
import { curve, pitchMarks, stadiumFrame } from './stadiumKit'
import { stadiumExclusions, stadiumModel } from './stadiums'
import type { StadiumInfo } from './types'

/** The surveyed pitch, turned 1.85° from north like the real one. */
const [cx, cz, s, c] = [-4122.85, -3738.75, 0.03227, 0.99948]
const world = (e: number, n: number): [number, number] => [cx + e * c - n * s, cz - e * s - n * c]
const info = {
  id: 'w73878564', name: 'Estadio Gigante de Arroyito', x: cx, z: cz,
  pitch: [...world(-34, 52.5), ...world(34, 52.5), ...world(34, -52.5), ...world(-34, -52.5)],
} as unknown as StadiumInfo
const none: Lettering = (_, across, up) => Array.from({ length: across * up }, () => false)
const all: Lettering = (_, across, up) => Array.from({ length: across * up }, () => true)
const by = (side: string) => STANDS.find((x) => x.side === side)!

describe('Gigante de Arroyito', () => {
  it('turns the local frame like the pitch and back', () => {
    const f = stadiumFrame(info)
    const [x, , z] = f.toWorld(80, 0, -20)
    expect(x).toBeCloseTo(world(80, -20)[0], 1)
    expect(z).toBeCloseTo(world(80, -20)[1], 1)
    const [e, n] = f.toLocal(x, z)
    expect([e, n]).toEqual([expect.closeTo(80, 5), expect.closeTo(-20, 5)])
  })

  it('never writes a stand back to front', () => {
    const { uv } = buildGigante(info).bowl
    let wrong = 0
    for (let t = 0; t < uv.length; t += 6) {
      const [u, v] = [(k: number) => uv[t + k * 2]!, (k: number) => uv[t + k * 2 + 1]!]
      if ((u(1) - u(0)) * (v(2) - v(0)) - (u(2) - u(0)) * (v(1) - v(0)) < -1e-9) wrong++
    }
    expect(wrong).toBe(0)
  })

  it('places every stand on its own side, reading left to right from the pitch', () => {
    const middle = (side: string) => planOf(by(side)).at(0.5, 0.5)
    expect(middle('regatas')[1]).toBeGreaterThan(55)
    expect(middle('genova')[1]).toBeLessThan(-55)
    expect(middle('rio')[0]).toBeGreaterThan(40)
    expect(middle('cordiviola')[0]).toBeLessThan(-40)
    for (const stand of [...STANDS, THIRD]) {
      const p = planOf(stand)
      const [a, b, m] = [p.at(0.4, 0), p.at(0.6, 0), p.at(0.5, 0)]
      // Looking at the stand from the pitch, "right" is the outward direction turned clockwise.
      const out = [p.at(0.5, 1)[0] - m[0], p.at(0.5, 1)[1] - m[1]] as const
      expect((b[0] - a[0]) * out[1] - (b[1] - a[1]) * out[0], stand.name).toBeGreaterThan(0)
    }
  })

  it('keeps the stands off the pitch', () => {
    for (const stand of STANDS)
      for (let k = 0; k <= 40; k++) {
        const [e, n] = planOf(stand).at(k / 40, 0)
        expect(Math.abs(e) > 35 || Math.abs(n) > 50, `${stand.name} ${e} ${n}`).toBe(true)
      }
  })

  it('has a third tier of about 3,500 seats, 116 m long and 16 m deep', () => {
    expect(curve(THIRD.inner).length).toBeCloseTo(116, 0)
    const plan = planOf(THIRD)
    expect(Math.hypot(plan.at(0.5, 1)[0] - plan.at(0.5, 0)[0], plan.at(0.5, 1)[1] - plan.at(0.5, 0)[1])).toBeCloseTo(16, 0)
    const seats = seatColors(THIRD, THIRD.tiers[0]!, none).flat().filter(Boolean).length
    expect(seats).toBeGreaterThan(3300)
    expect(seats).toBeLessThan(4000)
  })

  it('writes letters in seats, and only inside their field', () => {
    const rio = by('rio')
    const text = rio.texts[0]!
    const grid = seatColors(rio, rio.tiers[1]!, all)
    grid.forEach((row, r) => {
      const inked = row.some((x) => x === text.ink)
      expect(inked).toBe(r >= text.rows[0] && r < text.rows[1])
    })
    expect(seatColors(rio, rio.tiers[1]!, none).flat()).not.toContain(text.ink)
  })

  it('marks the pitch inside its own lines', () => {
    const marks = pitchMarks(105, 68)
    for (const [e0, n0, e1, n1] of marks) {
      expect(Math.max(Math.abs(e0), Math.abs(e1))).toBeLessThanOrEqual(34.001)
      expect(Math.max(Math.abs(n0), Math.abs(n1))).toBeLessThanOrEqual(52.501)
    }
    // Each penalty arc starts on the edge of its area, 16.5 m from the goal line.
    const arcs = marks.filter(([, n0]) => Math.abs(Math.abs(n0) - 36) < 0.01)
    expect(arcs.length).toBeGreaterThanOrEqual(2)
  })

  it('fits every strip in the texture without overlaps', () => {
    let end = 0
    for (const { y, h } of [...STRIPS.values()].sort((a, b) => a.y - b.y)) {
      expect(y).toBeGreaterThanOrEqual(end)
      end = y + h
    }
    expect(end).toBeLessThanOrEqual(ATLAS.height)
  })

  it('builds clean geometry with a walkable gallery under the third tier', () => {
    const model = buildGigante(info)
    for (const b of [model.bowl, model.frame]) {
      expect(b.position.length % 9).toBe(0)
      expect(b.position.every(Number.isFinite)).toBe(true)
      expect(b.normal.length).toBe(b.position.length)
    }
    expect((model.bowl.position.length + model.frame.position.length) / 9).toBeLessThan(150_000)
    const { vertices } = model.collider
    expect(vertices.every(Number.isFinite)).toBe(true)
    // The gallery meets the floor of the vomitories: no step to climb.
    const tier = THIRD.tiers[0]!
    expect(THIRD_FLOOR).toBeCloseTo(tier.y[0] + ((tier.y[1] - tier.y[0]) * (tier.mouth![0] - 1)) / tier.rows, 5)
  })

  it('seats face the pitch', () => {
    const f = stadiumFrame(info)
    for (const seat of seatSpots(info, (stand, tier) => seatColors(stand, tier, none)).filter((_, i) => i % 97 === 0)) {
      const away = (d: number): number => {
        const [e, n] = f.toLocal(seat.x + Math.sin(seat.yaw) * d, seat.z + Math.cos(seat.yaw) * d)
        return Math.hypot(e, n)
      }
      expect(away(5)).toBeLessThan(away(0))
    }
  })

  it('replaces the generic stands and clears the old ticket offices only', () => {
    const model = stadiumModel(info)
    // Only the goals are left of the generic stadium.
    expect(model.solids.length).toBeLessThanOrEqual(6)
    expect(model.solids.every((b) => b.position[1] < 3)).toBe(true)
    const holes = stadiumExclusions([info])
    expect(holes).toHaveLength(1)
    expect(holes[0]!.r).toBeLessThan(20)
  })
})
