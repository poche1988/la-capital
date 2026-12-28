import { describe, expect, it } from 'vitest'
import { Bay, Era, unpackCode } from './facadeAtlas'
import { buildFacades } from './facadeMesh'
import { barrioAt } from './barrios'
import { houseOf, isHouse, type HouseKind } from './houses'
import { pitchedRoof } from './mesh'
import type { ChunkBuilding, ChunkRoad } from './types'

const lot = (id: string, x: number, z: number, height = 3.2, w = 8.66, d = 16): ChunkBuilding => ({ id, footprint: [x, z, x + w, z, x + w, z + d, x, z + d], height, kind: 'yes', est: 1 })
const share = (x: number, z: number, height = 3.2): Record<HouseKind, number> => {
  const n = { chorizo: 0, racional: 0, chalet: 0, ingles: 0, petit: 0, obra: 0 }
  for (let i = 0; i < 600; i++) {
    const k = houseOf(lot(`h${i}`, x, z, height)).kind
    if (isHouse(k)) n[k] += 1 / 6
  }
  return n
}
const PICHINCHA = [-2000, -1300] as const
const FISHERTON = [-8800, -3000] as const

describe('houses of each neighbourhood', () => {
  it('old Italian fronts in Pichincha, gables in Fisherton', () => {
    expect(barrioAt(...PICHINCHA)).toBe('Pichincha')
    expect(barrioAt(...FISHERTON)).toMatch(/Fisherton/)
    const [p, f] = [share(...PICHINCHA), share(...FISHERTON)]
    expect(p.chorizo).toBeGreaterThan(60)
    expect(p.chalet).toBeLessThan(5)
    expect(f.chalet + f.ingles).toBeGreaterThan(60)
    expect(share(...PICHINCHA, 6.4).petit).toBeGreaterThan(2)
  })
  it('leaves towers, shops and settlements as they were', () => {
    for (const b of [lot('t', ...PICHINCHA, 32), { ...lot('s', ...PICHINCHA), kind: 'retail' }, { ...lot('v', ...PICHINCHA), kind: 'villa' }]) expect(houseOf(b)).toBe(b)
  })
  it('gives the old ones high rooms, balusters and a door at one side, and a gable only to those that have it', () => {
    const [x, z] = PICHINCHA
    const street: ChunkRoad = { id: 'r', kind: 'residential', width: 8, points: [x - 60, z - 8, x + 90, z - 8] }
    let balusters = 0
    for (let i = 0; i < 80; i++) {
      const b = houseOf(lot(`h${i}`, x, z))
      expect(pitchedRoof(b)).toBe(b.kind === 'chalet' || b.kind === 'ingles')
      const f = buildFacades([b], [street])
      expect(f.positions.every(Number.isFinite)).toBe(true)
      expect(f.lifts.length).toBe(f.positions.length / 3)
      if (b.kind !== 'chorizo') continue
      expect(b.height).toBeGreaterThan(4.5)
      const panels = Array.from({ length: f.bays.length / 16 }, (_, k) => ({ ...unpackCode(f.bays[k * 16 + 1]!), x: f.positions[k * 12]! }))
      expect(panels.every((q) => q.style % 4 === Era.Old)).toBe(true)
      if (panels.some((q) => q.bay === Bay.Balusters)) balusters++
      const doors = panels.filter((q) => q.bay === Bay.Door)
      expect(doors.length).toBeLessThan(2)
    }
    expect(balusters).toBeGreaterThan(10)
  })
  it('turns every face the way its normal points', () => {
    for (const at of [PICHINCHA, FISHERTON, [-900, 4000] as const])
      for (let i = 0; i < 60; i++) {
        const f = buildFacades([houseOf(lot(`k${i}`, at[0], at[1], i % 2 ? 3.2 : 6.4))])
        for (let t = 0; t < f.index.length; t += 3) {
          const [a, b, c] = [0, 1, 2].map((k) => Array.from(f.positions.slice(f.index[t + k]! * 3, f.index[t + k]! * 3 + 3))) as [number[], number[], number[]]
          const [u, v] = [b.map((q, k) => q - a[k]!), c.map((q, k) => q - a[k]!)] as [number[], number[]]
          const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
          const n = f.normals.slice(f.index[t]! * 3, f.index[t]! * 3 + 3)
          expect(cross.reduce((s, q, k) => s + q * n[k]!, 0)).toBeGreaterThan(-1e-3)
        }
      }
  })
})
