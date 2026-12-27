/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { BufferAttribute, BufferGeometry } from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FINE_STEP, parseRelief, reliefAt, reliefStep, setRelief } from '../../world/relief'
import { BRIDGE_SECTORS, PARTS, floorAt, parseBridges, raise, setFloorProbe, underBridge } from './bridgeData'
import data from './bridges.json'
import { levelOf, raiseRows } from './buildingLevel'
import { drape, drapeGeometry } from './drape'
import { LANDMARKS } from './landmarkRules'
import type { ChunkBuilding, ChunkRoad } from './types'

const bytes = (path: string): ArrayBuffer => Uint8Array.from(readFileSync(path)).buffer
const place = (id: string) => LANDMARKS.find((l) => l.id === id)!
/** Metres above the sea. */
const asl = (x: number, z: number): number => reliefAt(x, z) + 25

beforeAll(() => setRelief(parseRelief(bytes('public/relief/relief.bin'))))
afterAll(() => setRelief(null))

describe('ground heights', () => {
  it('drops from the city to the river at the monument and at Parque Urquiza', () => {
    const m = place('monumento')
    const theatre = place('anfiteatro')
    expect(asl(m.x, m.z)).toBeGreaterThan(8)
    const plateau = asl(theatre.x - 330, theatre.z + 200)
    expect(plateau - asl(theatre.x, theatre.z)).toBeGreaterThan(4)
    // The Paraná is about 4 m above the sea.
    expect(asl(1600, 600)).toBeLessThan(6)
  })
  it('has no steps between sectors of different detail', () => {
    let worst = 0
    for (let cx = -20; cx <= 5; cx++)
      for (let cz = -20; cz <= 20; cz++)
        for (let k = 5; k < 250; k += 40) {
          const [x, z] = [cx * 250, cz * 250]
          worst = Math.max(worst, Math.abs(reliefAt(x - 0.001, z + k) - reliefAt(x + 0.001, z + k)), Math.abs(reliefAt(x + k, z - 0.001) - reliefAt(x + k, z + 0.001)))
        }
    expect(worst).toBeLessThan(0.05)
  })
  it('rejects a file that is not a relief', () => {
    expect(() => parseRelief(new ArrayBuffer(64))).toThrow()
  })
})

describe('things laid on the hill', () => {
  // A rough sector: the one of the amphitheatre.
  const at = () => ({ x: Math.floor(place('anfiteatro').x / 250) * 250, z: Math.floor(place('anfiteatro').z / 250) * 250 })
  const area = (p: ArrayLike<number>): number => {
    let sum = 0
    for (let i = 0; i < p.length; i += 9) sum += Math.abs((p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!) - (p[i + 6]! - p[i]!) * (p[i + 5]! - p[i + 2]!)) / 2
    return sum
  }
  it('cuts ground along the cells without losing any, and then follows the hill', () => {
    const { x, z } = at()
    expect(reliefStep(x / 250, z / 250)).toBe(FINE_STEP)
    const flat = new Float32Array([x + 12, 0, z + 7, x + 40, 0, z + 90, x + 83, 0, z + 21])
    const [cut] = drape({ arrays: [flat], sizes: [3] }, reliefStep)
    expect(area(cut!)).toBeCloseTo(area(flat), 1)
    for (let i = 0; i < cut!.length; i += 9) {
      const [mx, mz] = [0, 2].map((c) => (cut![i + c]! + cut![i + 3 + c]! + cut![i + 6 + c]!) / 3) as [number, number]
      const corners = [0, 3, 6].reduce((s, k) => s + reliefAt(cut![i + k]!, cut![i + k + 2]!), 0) / 3
      expect(Math.abs(reliefAt(mx, mz) - corners)).toBeLessThan(0.02)
    }
  })
  it('splits a model only where it would stray', () => {
    const { x, z } = at()
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 100, 100, 0, 0]), 3))
    expect(drapeGeometry(g, x, z).index!.count).toBeGreaterThan(3)
    const tiny = new BufferGeometry()
    tiny.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0.2, 0.2, 0, 0]), 3))
    expect(drapeGeometry(tiny, x, z)).toBe(tiny)
  })
  it('stands buildings level, at the high side of their plot', () => {
    const { x, z } = at()
    const b = { id: 't', footprint: [x + 100, z + 100, x + 140, z + 100, x + 140, z + 140, x + 100, z + 140] } as unknown as ChunkBuilding
    const { lift, drop } = levelOf(b)
    const corners = [reliefAt(x + 100, z + 100), reliefAt(x + 140, z + 100), reliefAt(x + 140, z + 140), reliefAt(x + 100, z + 140)]
    expect(lift).toBeCloseTo(Math.max(...corners))
    expect(lift - drop).toBeCloseTo(Math.min(...corners))
    // Its windows end up on that level wherever they are.
    const rows = [x + 100, 3, z + 100, 0, 1, 1, x + 140, 3, z + 140, 0, 1, 1]
    raiseRows(rows, 0, b)
    expect(rows[1]! + reliefAt(rows[0]!, rows[2]!)).toBeCloseTo(3 + lift)
    expect(rows[7]! + reliefAt(rows[6]!, rows[8]!)).toBeCloseTo(3 + lift)
  })
})

describe('bridges of the Circunvalación', () => {
  const pieces = Object.entries(data.roads as Record<string, { p: number[]; h?: number[] }[]>)

  it('has the geometry of every sector it announces', () => {
    expect(BRIDGE_SECTORS.size).toBeGreaterThan(100)
    for (const id of BRIDGE_SECTORS) expect(existsSync(`public/relief/bridges/${id}.bin`), id).toBe(true)
    const id = [...BRIDGE_SECTORS][0]!
    const [cx, cz] = id.split('_').map(Number) as [number, number]
    const shapes = parseBridges(bytes(`public/relief/bridges/${id}.bin`), cx, cz)
    for (const part of PARTS) {
      const { positions, colors, index } = shapes[part]
      expect(colors.length).toBe(positions.length)
      for (const i of index) expect(i * 3).toBeLessThan(positions.length)
    }
    expect(() => parseBridges(new ArrayBuffer(64), 0, 0)).toThrow()
  })

  it('climbs without steps: each road joins its next piece at the same height, on drivable slopes', () => {
    let raised = 0
    let steepest = 0
    for (const [id, list] of pieces) {
      let end: number[] | null = null
      for (const { p, h } of list) {
        if (h) {
          raised++
          expect(h.length * 2, id).toBe(p.length)
        }
        const height = (k: number): number => h?.[k] ?? 0
        if (end && Math.hypot(end[0]! - p[0]!, end[1]! - p[1]!) < 0.05) expect(Math.abs(end[2]! - height(0)), id).toBeLessThan(0.3)
        for (let k = 1; k < p.length / 2; k++) {
          const run = Math.hypot(p[k * 2]! - p[k * 2 - 2]!, p[k * 2 + 1]! - p[k * 2 - 1]!)
          if (run > 8) steepest = Math.max(steepest, Math.abs(height(k) - height(k - 1)) / run)
        }
        end = [p.at(-2)!, p.at(-1)!, height(p.length / 2 - 1)]
      }
    }
    expect(raised).toBeGreaterThan(400)
    expect(steepest).toBeLessThan(0.16)
  })

  it('lifts the roads of the map and leaves the others alone', () => {
    const plain: ChunkRoad = { id: 'none', kind: 'residential', width: 8, points: [0, 0, 10, 0] }
    expect(raise(plain)).toEqual([plain])
    const [id, list] = pieces.find(([, l]) => l.some((x) => x.h))!
    const out = raise({ ...plain, id })
    expect(out).toHaveLength(list.length)
    expect(out.some((r) => Math.max(0, ...(r.heights ?? [])) > 0)).toBe(true)
    expect(new Set(out.map((r) => r.id)).size).toBe(out.length)
  })

  it('stands people and cars on a deck, or under it, by the height they are at', () => {
    const { p, h } = pieces.flatMap(([, l]) => l).find((x) => x.h && Math.max(...x.h) > 5.5)!
    const k = h!.indexOf(Math.max(...h!))
    const [x, z] = [p[k * 2]!, p[k * 2 + 1]!]
    expect(underBridge(x, z)).toBe(true)
    expect(underBridge(0, 0)).toBe(false)
    setFloorProbe((_x, _z, from) => (from >= 6 ? 6 : null))
    expect(floorAt(x, z, 6)).toBe(6)
    expect(floorAt(x, z, 0)).toBe(0)
    expect(floorAt(0, 0, 6)).toBe(0)
    setFloorProbe(null)
  })
})
