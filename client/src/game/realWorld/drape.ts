/**
 * Splits ground triangles along the cells of the relief (world/relief.ts), so that each piece lies on one flat facet and
 * follows the hill exactly instead of cutting through it.
 */

import { BufferAttribute, BufferGeometry } from 'three'
import { relief, reliefAt, reliefStep } from '../../world/relief'

interface Soup {
  /** Vertex attributes, `sizes[k]` values per vertex; the first is the position. */
  readonly arrays: readonly (Float32Array | undefined)[]
  readonly sizes: readonly number[]
}

type Vertex = number[]

/** Cuts convex polygons by the lines `value(vertex) = k * step`. */
function slice(polys: Vertex[][], value: (v: Vertex) => number, step: number): Vertex[][] {
  const out: Vertex[][] = []
  for (const poly of polys) {
    let rest = poly
    const vals = poly.map(value)
    const [min, max] = [Math.min(...vals), Math.max(...vals)]
    for (let k = Math.floor(min / step + 1e-4) + 1; k * step < max - 1e-3; k++) {
      const at = k * step
      const below: Vertex[] = []
      const above: Vertex[] = []
      for (let i = 0; i < rest.length; i++) {
        const [p, q] = [rest[i]!, rest[(i + 1) % rest.length]!]
        const [a, b] = [value(p) - at, value(q) - at]
        if (a <= 1e-4) below.push(p)
        if (a >= -1e-4) above.push(p)
        if ((a < -1e-4 && b > 1e-4) || (a > 1e-4 && b < -1e-4)) {
          const t = a / (a - b)
          const m = p.map((n, c) => n + (q[c]! - n) * t)
          below.push(m)
          above.push(m)
        }
      }
      if (below.length > 2) out.push(below)
      rest = above
      if (rest.length < 3) break
    }
    if (rest.length > 2) out.push(rest)
  }
  return out
}

const byX = (v: Vertex): number => v[0]!
const byZ = (v: Vertex): number => v[2]!
const byDiagonal = (v: Vertex): number => v[0]! + v[2]!

/** `stepAt` gives the cell size of a sector, 0 for flat. Triangles are not indexed; winding is kept. */
export function drape({ arrays, sizes }: Soup, stepAt: (cx: number, cz: number) => number): (Float32Array | undefined)[] {
  const position = arrays[0]!
  const width = sizes.reduce((a, b) => a + b, 0)
  const out: number[][] = arrays.map(() => [])
  const read = (i: number): Vertex => {
    const v: Vertex = []
    for (let k = 0; k < arrays.length; k++) for (let c = 0; c < sizes[k]!; c++) v.push(arrays[k]?.[i * sizes[k]! + c] ?? 0)
    return v
  }
  const write = (v: Vertex): void => {
    for (let k = 0, o = 0; k < arrays.length; o += sizes[k++]!) for (let c = 0; c < sizes[k]!; c++) out[k]!.push(v[o + c]!)
  }
  for (let i = 0; i + 2 < position.length / 3; i += 3) {
    let polys: Vertex[][] = [[read(i), read(i + 1), read(i + 2)]]
    const sector = (v: Vertex): string => `${Math.floor(v[0]! / 250)}_${Math.floor(v[2]! / 250)}`
    const first = sector(polys[0]![0]!)
    if (polys[0]!.some((v) => sector(v) !== first)) polys = slice(slice(polys, byX, 250), byZ, 250)
    for (const poly of polys) {
      let [x, z] = [0, 0]
      for (const v of poly) [x, z] = [x + v[0]! / poly.length, z + v[2]! / poly.length]
      const step = stepAt(Math.floor(x / 250), Math.floor(z / 250))
      const pieces = step ? slice(slice(slice([poly], byX, step), byZ, step), byDiagonal, step) : [poly]
      for (const p of pieces)
        for (let k = 1; k + 1 < p.length; k++) {
          const [a, b, c] = [p[0]!, p[k]!, p[k + 1]!]
          // Slivers left by a cut that grazes a corner.
          if (Math.abs((b[0]! - a[0]!) * (c[2]! - a[2]!) - (c[0]! - a[0]!) * (b[2]! - a[2]!)) + Math.abs(b[1]! - a[1]!) + Math.abs(c[1]! - a[1]!) < 1e-5) continue
          write(a)
          write(b)
          write(c)
        }
    }
  }
  return width ? out.map((o, k) => (arrays[k] ? new Float32Array(o) : undefined)) : []
}

const TOLERANCE = 0.02

/**
 * The same for a ready model standing at (ox, oz): only the triangles that would stray from the hill are split, and both
 * sides of an edge always agree. Returns the geometry itself when nothing needs it (level ground).
 */
export function drapeGeometry(g: BufferGeometry, ox: number, oz: number): BufferGeometry {
  if (!relief()) return g
  const p = g.getAttribute('position')
  const at = g.index
  const count = at ? at.count : p.count
  const vertex = (i: number): number => (at ? at.getX(i) : i)
  const heights = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) heights[i] = reliefAt(p.getX(i) + ox, p.getZ(i) + oz)
  const strays = (a: number, b: number): boolean => {
    const [ax, az, bx, bz] = [p.getX(a) + ox, p.getZ(a) + oz, p.getX(b) + ox, p.getZ(b) + oz]
    const length = Math.hypot(bx - ax, bz - az)
    if (length < 0.8) return false
    const parts = Math.min(40, Math.ceil(length / 2.5) + 1)
    for (let k = 1; k < parts; k++) {
      const t = k / parts
      if (Math.abs(reliefAt(ax + (bx - ax) * t, az + (bz - az) * t) - heights[a]! - (heights[b]! - heights[a]!) * t) > TOLERANCE) return true
    }
    return false
  }
  const keep: number[] = []
  const split: number[] = []
  for (let i = 0; i + 2 < count; i += 3) {
    const [a, b, c] = [vertex(i), vertex(i + 1), vertex(i + 2)]
    ;(strays(a, b) || strays(b, c) || strays(c, a) ? split : keep).push(a, b, c)
  }
  if (!split.length) return g
  const names = Object.keys(g.attributes).sort((a, b) => Number(b === 'position') - Number(a === 'position'))
  const sizes = names.map((n) => g.getAttribute(n).itemSize)
  const pick = (from: readonly number[], n: string, k: number): Float32Array => {
    const attribute = g.getAttribute(n)
    const out = new Float32Array(from.length * sizes[k]!)
    from.forEach((v, i) => {
      for (let c = 0; c < sizes[k]!; c++) out[i * sizes[k]! + c] = attribute.getComponent(v, c)
      if (n === 'position') {
        out[i * 3]! += ox
        out[i * 3 + 2]! += oz
      }
    })
    return out
  }
  const cut = drape({ arrays: names.map((n, k) => pick(split, n, k)), sizes }, reliefStep)
  const made = new BufferGeometry()
  names.forEach((n, k) => {
    const rest = cut[k]!
    const own = g.getAttribute(n)
    const all = new Float32Array(p.count * sizes[k]! + rest.length)
    for (let i = 0; i < p.count; i++) for (let c = 0; c < sizes[k]!; c++) all[i * sizes[k]! + c] = own.getComponent(i, c)
    all.set(rest, p.count * sizes[k]!)
    if (n === 'position')
      for (let i = p.count * 3; i < all.length; i += 3) {
        all[i]! -= ox
        all[i + 2]! -= oz
      }
    made.setAttribute(n, new BufferAttribute(all, sizes[k]!))
  })
  const extra = cut[0]!.length / 3
  const index = new Uint32Array(keep.length + extra)
  index.set(keep)
  for (let i = 0; i < extra; i++) index[keep.length + i] = p.count + i
  made.setIndex(new BufferAttribute(index, 1))
  made.computeBoundingSphere()
  return made
}
