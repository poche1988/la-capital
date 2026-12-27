import { describe, expect, it } from 'vitest'
import { ATLAS, BOXES, buildColoso, COLOSO_ID, floorOf, lengthOf, MESSI_STAIRS, nearestU, planOf, RINGS, seatColors, seatSpots, spanAt, STRIPS, tallest, TOWERS, UPPERS } from './coloso'
import { ARENA, FENCES, KIOSK, OFFICE_TOWER, stretches } from './colosoClub'
import { avenuePalms, clubLayout, COLOSO_SITE } from './colosoGrounds'
import { SIGN_ATLAS, SIGNS } from './colosoKit'
import { redWash, washers } from './colosoNight'
import roads from './colosoRoads.json'
import { stadiumFrame, type P2, type P3 } from './stadiumKit'
import { stadiumExclusions, stadiumModel } from './stadiums'
import type { StadiumInfo } from './types'

const info = { ...COLOSO_SITE, name: 'Estadio Marcelo Bielsa' } as unknown as StadiumInfo
const model = buildColoso(info)
const frame = stadiumFrame(info)
const ring = (key: string) => RINGS.find((r) => r.key === key)!
const upper = (key: string) => UPPERS.find((t) => t.key === key)!

/** Distance along a segment to the first solid triangle it meets, 0..1; Infinity if it is clear. */
function hit(a: P3, b: P3): number {
  const { vertices: v } = model.collider
  const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  let first = Infinity
  for (let i = 0; i < v.length; i += 9) {
    const [e1, e2]: [P3, P3] = [[v[i + 3]! - v[i]!, v[i + 4]! - v[i + 1]!, v[i + 5]! - v[i + 2]!], [v[i + 6]! - v[i]!, v[i + 7]! - v[i + 1]!, v[i + 8]! - v[i + 2]!]]
    const p: P3 = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]
    if (Math.abs(det) < 1e-9) continue
    const s: P3 = [a[0] - v[i]!, a[1] - v[i + 1]!, a[2] - v[i + 2]!]
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det
    if (u < 0 || u > 1) continue
    const q: P3 = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]]
    const w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det
    if (w < 0 || u + w > 1) continue
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det
    if (t >= 0 && t <= 1 && t < first) first = t
  }
  return first
}
/** A walker 0.7 m wide and 1.7 m tall fits along the path. */
function expectClear(path: readonly P2[], label: string): void {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [se, sn] = [(-(b[1] - a[1]) / l) * 0.35, ((b[0] - a[0]) / l) * 0.35]
    for (const k of [-1, 0, 1]) for (const y of [0.5, 1.2, 1.7])
      expect(hit(frame.toWorld(a[0] + se * k, y, a[1] + sn * k), frame.toWorld(b[0] + se * k, y, b[1] + sn * k)), `${label}: ${a} -> ${b} at ${y} m, side ${k}`).toBe(Infinity)
  }
}

describe('El Coloso', () => {
  it('names each stand on its own side, reading left to right from the pitch', () => {
    const middle = (key: string) => planOf(ring(key).stations).at(0.5, 0.5)
    expect(middle('norte')[1]).toBeGreaterThan(55)
    expect(middle('sur')[1]).toBeLessThan(-55)
    expect(middle('este')[0]).toBeGreaterThan(45)
    expect(middle('visera')[0]).toBeLessThan(-55)
    for (const r of RINGS) {
      const p = planOf(r.stations)
      const [a, b, m, o] = [p.at(0.45, 0), p.at(0.55, 0), p.at(0.5, 0), p.at(0.5, 1)]
      expect((b[0] - a[0]) * (o[1] - m[1]) - (b[1] - a[1]) * (o[0] - m[0]), r.name).toBeGreaterThan(0)
    }
    for (const t of UPPERS) expect(t.along[0] * t.out[1] - t.along[1] * t.out[0], t.name).toBe(1)
    expect(upper('messi').out).toEqual([0, 1])
    expect(upper('maradona').out).toEqual([0, -1])
    expect(upper('maxi').out).toEqual([1, 0])
  })

  it('keeps the stands off the pitch', () => {
    for (const r of RINGS)
      for (let k = 0; k <= 60; k++) {
        const [e, n] = planOf(r.stations).at(k / 60, 0)
        expect(Math.abs(e) > 47 || Math.abs(n) > 56, `${r.name} ${e} ${n}`).toBe(true)
      }
    expect(BOXES.e[1]).toBeLessThan(-38)
  })

  it('steps the back of every upper tier, highest in the middle, red on the left and black on the right', () => {
    for (const t of UPPERS) {
      const rows = t.spans.map(([, r]) => r)
      const top = rows.indexOf(tallest(t))
      for (let i = 1; i < rows.length; i++) expect(rows[i]! > rows[i - 1]!, t.name).toBe(i <= top)
      expect(t.split / lengthOf(t)).toBeGreaterThan(0.45)
      expect(t.split / lengthOf(t)).toBeLessThan(0.55)
      // Room to walk out of the vomitories, under every step of the back.
      for (const a of t.vomitories) expect(spanAt(t, a)).toBeGreaterThan(t.mouth[1] + 4)
    }
    expect(UPPERS.map((t) => t.vomitories.length)).toEqual([2, 4, 2])
    expect(upper('messi').frames).toBe(13)
  })

  it('lets a player walk from the pitch out through the four corners', () => {
    const through = (key: string, from: number, past: number): P2[] => {
      const p = planOf(ring(key).stations)
      const u = nearestU(p, ring(key).doors[0]!)
      return [p.at(u, from), p.at(u, past)]
    }
    const clear = (gate: readonly P2[], key: string, from: number): void => expectClear([...gate, ...through(key, from, 1.12)], key)
    clear([[-38, 50], [-39.7, 57]], 'norte', -0.03)
    clear([[-38, -50], [-39.7, -57.1]], 'sur', -0.03)
    clear([[39, 50], [40.8, 53.4], [46.5, 57]], 'noreste', -0.25)
    clear([[38, -50], [40, -55.2], [45.5, -57.4]], 'sureste', -0.25)
  })

  it('leads from the street up to the galleries', () => {
    for (const t of UPPERS) {
      const floor = floorOf(t)
      for (const a of t.vomitories) {
        const b = (t.mouth[1] + 2) * t.row
        const [e, n] = [t.origin[0] + t.along[0] * a + t.out[0] * b, t.origin[1] + t.along[1] * a + t.out[1] * b]
        // Floor under the gallery, headroom above it, and a way out to the seats.
        expect(hit(frame.toWorld(e, floor + 0.5, n), frame.toWorld(e, floor - 0.5, n)), t.name).toBeCloseTo(0.5, 1)
        expect(hit(frame.toWorld(e, floor + 0.2, n), frame.toWorld(e, floor + 2.1, n)), t.name).toBe(Infinity)
        const out = (t.mouth[0] - 0.7) * t.row
        expect(hit(frame.toWorld(e, floor + 1, n), frame.toWorld(t.origin[0] + t.along[0] * a + t.out[0] * out, floor + 1, t.origin[1] + t.along[1] * a + t.out[1] * out)), t.name).toBe(Infinity)
      }
      for (const s of t.stairs) expect(s.flights % 2).toBe(0)
    }
  })

  it('climbs from the yard to the Messi gallery by both outer stairs and the flights inside', () => {
    const tier = UPPERS.find((t) => t.key === 'messi')!
    const M = MESSI_STAIRS
    const floor = floorOf(tier)
    const rear = tier.columns[1]
    const ground = (a: number, b: number, y: number, step: number): number => {
      const p = [tier.origin[0] + a, tier.origin[1] + b] as const
      return y + step - 2 * step * hit(frame.toWorld(p[0], y + step, p[1]), frame.toWorld(p[0], y - step, p[1]))
    }
    M.at.forEach((middle, i) => {
      const length = M.top + M.flights * M.run + (M.flights - 1) * M.rest
      let y = 0
      for (let d = length - 0.05; d > -2; d -= 0.4) {
        const next = ground(middle + 1.5, rear + d, y, 0.6)
        expect(Math.abs(next - y), `outer ${i} at ${d}`).toBeLessThan(0.35)
        y = next
      }
      expect(y).toBeCloseTo(M.floors[1], 1)
      const [foot, head] = M.shafts[i]!
      const s = Math.sign(head - foot)
      for (let a = foot - s * 0.5; s * (head + s * 0.6 - a) > 0; a += s * 0.4) {
        const next = ground(a, (M.b[0] + M.b[1]) / 2, y, 0.6)
        expect(Math.abs(next - y), `inner ${i} at ${a}`).toBeLessThan(0.35)
        y = next
      }
      expect(y).toBeCloseTo(floor, 1)
    })
  })

  it('washes the outer faces in red at night and never the terraces', () => {
    const red = redWash(model.frame, washers().map((w) => ({ ...w, at: model.toWorld(...w.at) })), 0)
    expect(red.position.length).toBe(red.color.length)
    expect(red.position.length / 9).toBeGreaterThan(5000)
    expect(red.position.length / 9).toBeLessThan(120_000)
    for (let i = 0; i < red.color.length; i += 3) expect(red.color[i]!).toBeGreaterThanOrEqual(red.color[i + 1]!)
  })

  it('fits every terrace, crown, board and sign in its atlas', () => {
    for (const s of STRIPS.values()) expect(s.y + s.h).toBeLessThan(ATLAS.height - 2)
    for (const [key, [x, y, w, h]] of SIGNS) {
      expect(x + w, key).toBeLessThan(SIGN_ATLAS.width)
      expect(y + h, key).toBeLessThan(SIGN_ATLAS.height)
    }
  })

  it('seats both side stands: black in front, red behind', () => {
    const count = (key: string) => seatColors(ring(key)).flat().filter(Boolean).length
    expect(count('este')).toBeGreaterThan(2500)
    expect(count('visera')).toBeGreaterThan(3500)
    const grid = seatColors(ring('visera'))
    expect(new Set(grid[0]!.filter(Boolean)).size).toBe(1)
    expect(grid[0]!.find(Boolean)).not.toBe(grid[18]!.find(Boolean))
    expect(seatSpots(info).every((s) => s.y >= 0 && s.y < 9)).toBe(true)
  })

  it('never writes a sign or a stand back to front', () => {
    for (const [name, b] of [['signs', model.signs], ['bowl', model.bowl]] as const) {
      const wrong: string[] = []
      for (let t = 0; t < b.uv.length; t += 6) {
        const [u, v] = [(k: number) => b.uv[t + k * 2]!, (k: number) => b.uv[t + k * 2 + 1]!]
        // Triangles run anticlockwise seen from the front; so must their texture.
        if ((u(1) - u(0)) * (v(2) - v(0)) - (u(2) - u(0)) * (v(1) - v(0)) < -1e-9) wrong.push(frame.toLocal(b.position[(t / 2) * 3]!, b.position[(t / 2) * 3 + 2]!).map((x) => x.toFixed(1)) + ' y ' + b.position[(t / 2) * 3 + 1]!.toFixed(1))
      }
      expect([...new Set(wrong)], name).toEqual([])
    }
  })

  it('keeps clean geometry', () => {
    for (const b of [model.bowl, model.frame, model.signs, model.glass, model.chain, model.bars]) {
      expect(b.position.length % 9).toBe(0)
      expect(b.position.every(Number.isFinite)).toBe(true)
      expect(b.uv.length / 2).toBe(b.position.length / 3)
    }
    expect(model.frame.position.length / 9).toBeLessThan(160_000)
  })

  it('leaves only the goals and pitch to the shared stadium code', () => {
    const shared = stadiumModel(info)
    expect(shared.solids).toHaveLength(6)
    expect(stadiumExclusions([info])).toHaveLength(1)
    expect(info.id).toBe(COLOSO_ID)
  })
})

describe('the club around El Coloso', () => {
  const lines = (roads as { points: number[]; width: number }[]).map((r) => {
    const p: P2[] = []
    for (let i = 0; i + 1 < r.points.length; i += 2) p.push(frame.toLocal(r.points[i]!, r.points[i + 1]!))
    return { p, half: r.width / 2 }
  })
  const toRoad = ([e, n]: P2): number =>
    Math.min(...lines.flatMap(({ p, half }) => p.slice(1).map((b, i) => {
      const a = p[i]!
      const [x, y] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((e - a[0]) * x + (n - a[1]) * y) / (x * x + y * y || 1)))
      return Math.hypot(e - a[0] - x * t, n - a[1] - y * t) - half
    })))

  it('fences the grounds without touching the avenues, with every numbered gate open', () => {
    for (const f of FENCES) {
      for (const p of f.points) expect(toRoad(p), `${f.name} ${p}`).toBeGreaterThan(2)
      const { pieces, openings } = stretches(f)
      expect(openings).toHaveLength(f.gates.length)
      for (const { a, b, gate } of openings) {
        expect(Math.hypot(a[0] - b[0], a[1] - b[1]), f.name).toBeGreaterThan(1.9)
        expect(Math.hypot((a[0] + b[0]) / 2 - gate.at[0], (a[1] + b[1]) / 2 - gate.at[1]), f.name).toBeLessThan(2.2)
      }
      expect(pieces.length).toBeGreaterThan(0)
    }
    const doors = FENCES.flatMap((f) => f.gates.map((g) => g.door)).filter(Boolean)
    for (const d of ['4A', '4B', '5', '9']) expect(doors).toContain(d)
  })

  it("puts the members' kiosk between the main entrance and the pavement, beside the covered arena", () => {
    expect(toRoad([KIOSK.at[0], KIOSK.at[1] + KIOSK.ring])).toBeGreaterThan(2.65)
    expect(KIOSK.at[0]).toBeGreaterThan(OFFICE_TOWER.at[0])
    expect(OFFICE_TOWER.at[0]).toBeGreaterThan(ARENA.e[1])
    expect(ARENA.n[1] - ARENA.n[0]).toBeGreaterThan(55)
  })

  it('stands the floodlights clear of the stands and of the streets', () => {
    for (const t of TOWERS) {
      expect(toRoad(t)).toBeGreaterThan(3)
      for (const r of RINGS) {
        const p = planOf(r.stations)
        for (let k = 0; k <= 80; k++) {
          const [[a, b], [c, d]] = [p.at(k / 80, 0.5), p.at(k / 80, 1)]
          expect((t[0] - c) * (c - a) + (t[1] - d) * (d - b) > 0 || Math.hypot(t[0] - c, t[1] - d) > 1.5, `${r.name} ${t}`).toBe(true)
        }
      }
    }
  })

  it('replaces the old shells, paves the club and plants the palms of the avenue off the asphalt', () => {
    const [x, , z] = frame.toWorld(-90, 0, 0)
    const [u, , w] = frame.toWorld(400, 0, 0)
    const at = (e: number, n: number): [number, number, number, number, number] => [frame.toWorld(e, 0, n)[0], frame.toWorld(e, 0, n)[2], 0, 3, 1]
    const layers: Record<string, number[]> = { apron: [], paths: [] }
    const out = clubLayout({ footprints: [[x, z, x + 1, z], [u, w, u + 1, w]], layers, models: { Tower: [1, 2, 3, 1], Lamp: [] }, tree: [at(0, 90), at(300, 90)] })
    expect(out.footprints).toHaveLength(1)
    expect(out.models).not.toHaveProperty('Tower')
    expect(out.layers.apron!.length).toBeGreaterThan(100)
    expect(out.layers.parking!.length).toBeGreaterThan(30)
    expect(out.tree.filter((t) => t[2] !== 2)).toHaveLength(1)
    const palms = avenuePalms()
    expect(palms.length).toBeGreaterThan(30)
    for (const p of palms) expect(toRoad(p), `${p}`).toBeGreaterThan(2.8)
  })
})
