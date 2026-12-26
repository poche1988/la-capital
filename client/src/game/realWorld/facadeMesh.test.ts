import { describe, expect, it } from 'vitest'
import { Finish, FINISH_STRIDE, facadeFinish } from './facadeAtlas'
import { buildFacades } from './facadeMesh'

const house = { id: 'w1', footprint: [0, 0, 14, 0, 14, 7, 0, 7], height: 9.6, kind: 'house' }

describe('buildFacades', () => {
  it('cuts walls into bays and storeys with uvs inside the atlas', () => {
    const f = buildFacades([house])
    const quads = f.positions.length / 18
    // perimeter 42 m: 4+2+4+2 = 12 bays, 3 storeys each
    expect(quads).toBe(36)
    expect(f.uvs.length / 2).toBe(f.positions.length / 3)
    expect(Math.min(...f.uvs)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...f.uvs)).toBeLessThanOrEqual(1)
  })
  it('keeps tanks off pitched roofs, narrow lots and concave courtyards', () => {
    const details = { Tank: [] as number[], Reveal: [] as number[], Garage: [] as number[], Condenser: [] as number[] }
    const modules = { details, balconies: [] as number[], shops: [] as number[] }
    const high = Array.from({ length: 16 }, (_, i) => ({ ...house, height: 15, id: 'block'+i }))
    buildFacades([house, ...high.map(b=>({...b, footprint: [0,0,12,0,12,2,2,2,2,12,0,12]})),
      ...high.map(b=>({...b, footprint: [0,0,1,0,1,10,0,10]}))], modules)
    expect(details.Tank).toHaveLength(0)
    buildFacades(high, modules)
    expect(details.Tank.length).toBeGreaterThan(0)
    expect(details.Tank.slice(0,3)).toEqual([7,15.16,3.5])
    for (const rows of Object.values(details)) expect(rows.length % 6).toBe(0)
  })
  it('is deterministic and covers the full height', () => {
    const a = buildFacades([house])
    const b = buildFacades([house])
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions))
    const ys = Array.from(a.positions).filter((_, i) => i % 3 === 1)
    expect(Math.max(...ys)).toBeCloseTo(9.6)
  })
  it('orients the projecting modules outside both footprint windings', () => {
    for (const footprint of [house.footprint, [0, 7, 14, 7, 14, 0, 0, 0]]) {
      const modules = { shops: [] as number[], balconies: [] as number[] }
      buildFacades(Array.from({ length: 24 }, (_, i) => ({ ...house, footprint, id: 'building' + i })), modules)
      for (const rows of [modules.shops, modules.balconies]) {
        expect(rows.length).toBeGreaterThan(0)
        expect(rows.length % 6).toBe(0)
        for (let i = 0; i < rows.length; i += 6) {
          const [x = 0, , z = 0, yaw = 0] = rows.slice(i, i + 4)
          expect((x - 7) * Math.sin(yaw) + (z - 3.5) * Math.cos(yaw)).toBeGreaterThan(0)
        }
      }
    }
  })

  it('ignores degenerate footprints', () => {
    expect(buildFacades([{ ...house, footprint: [0, 0, 1, 1] }]).positions.length).toBe(0)
  })
  it('packs one wall finish per building into the bay ids, mixing brick and plaster', () => {
    const f = buildFacades([house])
    const finishes = new Set(Array.from(f.bays, (b) => Math.floor(b / FINISH_STRIDE)))
    expect(finishes.size).toBe(1)
    for (const b of f.bays) expect(b % FINISH_STRIDE).toBeLessThan(FINISH_STRIDE)
    const low = Array.from({ length: 400 }, (_, i) => facadeFinish(i * 2654435761, 2))
    expect(low).toContain(Finish.Brick)
    expect(low).toContain(Finish.Plaster)
    expect(low).not.toContain(Finish.Concrete)
    const towers = Array.from({ length: 400 }, (_, i) => facadeFinish(i * 2654435761, 10))
    expect(towers).toContain(Finish.Concrete)
  })
})
