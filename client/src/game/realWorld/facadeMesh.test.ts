import { describe, expect, it } from 'vitest'
import { Bay, Era, Finish, facadeEra, facadeFinish, packCode, unpackCode } from './facadeAtlas'
import { buildDecks, buildFacades, type FacadeMesh, type Modules } from './facadeMesh'
import { FACADE_GLSL, toWgsl } from './facadeShader'
import type { ChunkRoad } from './types'

const house = { id: 'w1', footprint: [0, 0, 14, 0, 14, 7, 0, 7], height: 9.6, kind: 'house' }
const street: ChunkRoad = { id: 'r', kind: 'residential', width: 8, points: [-60, -8, 90, -8] }
const modules = (): Modules => ({ balconies: [], shops: [], condensers: [], tanks: [] })
/** One entry per panel: its bay type, outward normal and lowest and highest point. */
const panels = (f: FacadeMesh) =>
  Array.from({ length: f.positions.length / 12 }, (_, i) => {
    const ys = [0, 1, 2, 3].map((k) => f.positions[i * 12 + k * 3 + 1]!)
    return { ...unpackCode(f.bays[i * 16 + 1]!), n: Array.from(f.normals.slice(i * 12, i * 12 + 3)), x: f.positions[i * 12]!, z: f.positions[i * 12 + 2]!, lo: Math.min(...ys), hi: Math.max(...ys) }
  })
const block = (n: number, extra: object = {}) => Array.from({ length: n }, (_, i) => ({ ...house, id: 'building' + i, ...extra }))

describe('buildFacades', () => {
  it('gives every vertex its attributes and an index inside the mesh', () => {
    const f = buildFacades([house])
    const n = f.positions.length / 3
    expect(n).toBeGreaterThan(36 * 4)
    expect([f.normals.length / 3, f.colors.length / 3, f.uvs.length / 2, f.bays.length / 4]).toEqual([n, n, n, n])
    expect(Math.max(...f.index)).toBe(n - 1)
    expect(f.positions.every(Number.isFinite)).toBe(true)
  })

  it('turns triangles the way their normal points, for both footprint windings', () => {
    for (const footprint of [house.footprint, [0, 7, 14, 7, 14, 0, 0, 0]]) {
      for (const b of block(12, { footprint, height: 19.2 })) {
        const f = buildFacades([b])
        for (let t = 0; t < f.index.length; t += 3) {
          const [a, c, d] = [0, 1, 2].map((k) => Array.from(f.positions.slice(f.index[t + k]! * 3, f.index[t + k]! * 3 + 3))) as [number[], number[], number[]]
          const [u, v] = [c.map((x, i) => x - a[i]!), d.map((x, i) => x - a[i]!)] as [number[], number[]]
          const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
          const n = Array.from(f.normals.slice(f.index[t]! * 3, f.index[t]! * 3 + 3))
          expect(cross.reduce((s, x, i) => s + x * n[i]!, 0)).toBeGreaterThanOrEqual(0)
        }
        // The street wall at z = 0 looks away from the building.
        const front = panels(f).filter((p) => p.z === 0 && p.n[0] === 0 && p.hi <= 19.3 && p.bay === Bay.Window)
        expect(front.every((p) => p.n[2] === -1)).toBe(true)
      }
    }
  })

  it('leaves party walls blind and does not build what a neighbour hides', () => {
    const low = { id: 'low', footprint: [14, 0, 24, 0, 24, 7, 14, 7], height: 3.2, kind: 'house' }
    for (const b of block(20, { height: 16 })) {
      const side = panels(buildFacades([b, low], [street])).filter((p) => p.n[0] === 1 && Math.abs(p.x - 14) < 0.01 && p.lo < 16 && p.hi > 1)
        .filter((p) => p.hi - p.lo > 1.5)
      expect(side.length).toBeGreaterThan(0)
      for (const p of side) expect(p.bay).toBe(Bay.Party)
      expect(Math.min(...side.map((p) => p.lo))).toBeCloseTo(3.2)
    }
  })

  it('keeps shops, balconies and entrances on the street', () => {
    const seen = new Set<number>()
    for (const b of block(80, { height: 16 })) {
      for (const p of panels(buildFacades([b], [street]))) {
        if (p.bay !== Bay.Shop && p.bay !== Bay.Balcony && p.bay !== Bay.Lobby && p.bay !== Bay.Garage) continue
        seen.add(p.bay)
        expect(p.n[2]).toBe(-1)
      }
    }
    expect([...seen].sort()).toEqual([Bay.Balcony, Bay.Garage, Bay.Lobby, Bay.Shop].sort())
  })

  it('stacks the openings of each column', () => {
    for (const b of block(30, { height: 19.2 })) {
      const byColumn = new Map<number, Set<number>>()
      for (const p of panels(buildFacades([b], [street]))) {
        if (p.n[2] !== -1 || p.z !== 0 || p.lo < 3 || p.hi > 19.3 || p.hi - p.lo < 3) continue
        byColumn.set(p.x, (byColumn.get(p.x) ?? new Set()).add(p.bay))
      }
      for (const kinds of byColumn.values()) expect(kinds.size).toBe(1)
    }
  })

  it('stands the modules outside the wall and the tanks on roofs that hold them', () => {
    const m = modules()
    buildFacades(block(60, { height: 9.6, kind: 'retail' }), undefined, m)
    for (const rows of [m.balconies, m.shops]) {
      expect(rows.length).toBeGreaterThan(0)
      for (let i = 0; i < rows.length; i += 6) expect((rows[i]! - 7) * Math.sin(rows[i + 3]!) + (rows[i + 2]! - 3.5) * Math.cos(rows[i + 3]!)).toBeGreaterThan(0)
    }
    expect(m.tanks.length).toBeGreaterThan(0)
    expect(m.tanks[1]).toBeCloseTo(9.76)
    const narrow = modules()
    buildFacades([...block(16, { footprint: [0, 0, 12, 0, 12, 2, 2, 2, 2, 12, 0, 12], height: 15 }), ...block(16, { footprint: [0, 0, 1, 0, 1, 10, 0, 10], height: 15 })], undefined, narrow)
    expect(narrow.tanks).toHaveLength(0)
  })

  it('is deterministic and ignores degenerate footprints', () => {
    expect(buildFacades([house]).positions).toEqual(buildFacades([house]).positions)
    expect(buildFacades([{ ...house, footprint: [0, 0, 1, 1] }]).positions.length).toBe(0)
  })
})

describe('buildDecks', () => {
  it('covers flat roofs with triangles that face up whatever the winding', () => {
    for (const footprint of [[0, 0, 20, 0, 20, 10, 10, 10, 10, 20, 0, 20], [0, 20, 10, 20, 10, 10, 20, 10, 20, 0, 0, 0]]) {
      const { positions: p } = buildDecks([{ ...house, footprint, height: 12 }])
      let area = 0
      for (let i = 0; i < p.length; i += 9) {
        const up = (p[i + 5]! - p[i + 2]!) * (p[i + 6]! - p[i]!) - (p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!)
        expect(up).toBeGreaterThan(0)
        area += up / 2
      }
      expect(area).toBeCloseTo(300)
    }
  })
})

describe('facade vocabulary', () => {
  it('packs and unpacks the panel code', () => {
    expect(unpackCode(packCode(Bay.Lobby, Finish.Stone, 7))).toEqual({ bay: Bay.Lobby, finish: Finish.Stone, style: 7 })
  })
  it('keeps old houses low and concrete off them', () => {
    const seeds = Array.from({ length: 400 }, (_, i) => Math.imul(i, 2654435761) >>> 0)
    expect(seeds.some((s) => facadeEra(s, 2) === Era.Old)).toBe(true)
    expect(seeds.some((s) => facadeEra(s, 12) === Era.Old)).toBe(false)
    expect(seeds.some((s) => facadeFinish(s, 2) === Finish.Concrete)).toBe(false)
    expect(seeds.some((s) => facadeFinish(s, 10) === Finish.Concrete)).toBe(true)
  })
})

describe('toWgsl', () => {
  it('translates the shared source completely, entry point first', () => {
    const wgsl = toWgsl(FACADE_GLSL)
    expect(wgsl.startsWith('fn facadeBay(p: vec2f, size: vec2f, code: f32')).toBe(true)
    expect(wgsl).toContain('-> mat4x4f {')
    expect(wgsl).not.toMatch(/\b(float|vec[234]|mat4)\b/)
    expect(wgsl).not.toContain('?')
    expect((wgsl.match(/\{/g) ?? []).length).toBe((wgsl.match(/\}/g) ?? []).length)
  })
})
