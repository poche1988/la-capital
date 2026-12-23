import { describe, expect, it } from 'vitest'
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
})
