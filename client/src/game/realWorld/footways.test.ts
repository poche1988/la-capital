import { describe, expect, it } from 'vitest'
import { splitFootways } from './footways'
import type { ChunkRoad } from './types'

const street: ChunkRoad = { id: 's', kind: 'primary', width: 10, points: [0, -50, 0, 50] }
const path: ChunkRoad = { id: 'p', kind: 'footway', width: 2, points: [-20, 0, 20, 0] }

describe('splitFootways', () => {
  it('stops a path at both kerbs and paints a zebra between them', () => {
    const { paths, crossings } = splitFootways([street, path], [street])
    expect(paths.map((p) => p.points)).toEqual([[-20, 0, -5, 0], [5, 0, 20, 0]])
    expect(crossings).toEqual([{ x0: -5, z0: 0, x1: 5, z1: 0, zebra: true }])
  })
  it('paints one zebra when the path has a vertex in the middle of the street', () => {
    const { crossings } = splitFootways([{ ...path, points: [-20, 0, 0, 0, 20, 0] }], [street])
    expect(crossings).toEqual([{ x0: -5, z0: 0, x1: 5, z1: 0, zebra: true }])
  })
  it('drops a path running inside the carriageway without painting it', () => {
    const along = { ...path, points: [1, -20, 1, 20] }
    const { paths, crossings } = splitFootways([along], [street])
    expect(paths).toEqual([])
    expect(crossings.some((c) => c.zebra)).toBe(false)
  })
  it('paints the whole zebra when the path meets a bend at its vertex', () => {
    const bend = { ...street, points: [-30, -40, 0, 0, -30, 40] }
    const { paths, crossings } = splitFootways([{ ...path, points: [-20, 0, 0, 0, 20, 0] }], [bend])
    expect(paths.at(-1)?.points[0]).toBeCloseTo(5)
    expect(crossings.at(-1)?.x1).toBeCloseTo(5)
  })
  it('keeps a clear path whole', () => {
    const clear = { ...path, points: [20, 0, 30, 0, 30, 10] }
    expect(splitFootways([clear], [street]).paths).toEqual([clear])
  })
})
