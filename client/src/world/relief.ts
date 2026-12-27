/**
 * Natural ground heights of Rosario (docs/RELIEF.md), written by tools/worldgen/relief.py. The game logic and the
 * physics live in flat coordinates, with y measured from the ground; `reliefAt` says where that ground is drawn. The
 * surface is made of triangles: each square cell (25 m, or 5 m in rough sectors) splits from its x1,z0 corner to x0,z1.
 */

export interface Relief {
  /** First sector covered and how many, along x and z. */
  readonly cx: number
  readonly cz: number
  readonly nx: number
  readonly nz: number
  /** Metres; a sample every 25 m, row by row along z. */
  readonly coarse: Float32Array
  /** Rough sectors by `(cz - this.cz) * nx + cx - this.cx`: position in `tiles`, or -1. */
  readonly index: Float32Array
  /** 51 × 51 samples per rough sector, one after another. */
  readonly tiles: Float32Array
}

const SECTOR = 250
/** Samples along the side of a rough sector. */
export const TILE = 51
export const COARSE_STEP = 25
export const FINE_STEP = 5

export function parseRelief(buffer: ArrayBuffer): Relief {
  const view = new DataView(buffer)
  if (view.getUint32(0) !== 0x52454c31) throw new Error('Not a relief file')
  const [cx, cz, nx, nz, step, fine, count] = Array.from({ length: 7 }, (_, i) => view.getInt32(4 + i * 4, true)) as [number, number, number, number, number, number, number]
  if (step !== COARSE_STEP || fine !== FINE_STEP) throw new Error('Unexpected relief grid')
  let at = 32
  const read = (n: number): Float32Array => {
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++, at += 2) out[i] = view.getInt16(at, true) / 100
    return out
  }
  const coarse = read((nx * 10 + 1) * (nz * 10 + 1))
  const index = new Float32Array(nx * nz).fill(-1)
  for (let i = 0; i < count; i++, at += 4) index[(view.getInt16(at + 2, true) - cz) * nx + view.getInt16(at, true) - cx] = i
  return { cx, cz, nx, nz, coarse, index, tiles: read(count * TILE * TILE) }
}

/** Height on the triangle of a cell that holds the point; `u`, `v` count cells from the first sample. */
function facet(data: Float32Array, first: number, stride: number, cells: number, u: number, v: number): number {
  const i = Math.min(cells - 1, Math.floor(u))
  const j = Math.min(cells - 1, Math.floor(v))
  const [fu, fv] = [u - i, v - j]
  const o = first + j * stride + i
  const [a, b, c, d] = [data[o]!, data[o + 1]!, data[o + stride]!, data[o + stride + 1]!]
  return fu + fv <= 1 ? a + (b - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (b - d) * (1 - fv)
}

let current: Relief | null = null

export const relief = (): Relief | null => current
export function setRelief(r: Relief | null): void {
  current = r
}

/** Metres from y = 0 (25 m above the sea) to the ground at a point. Without a relief the city is flat. */
export function reliefAt(x: number, z: number): number {
  const r = current
  if (!r) return 0
  const sx = Math.max(0, Math.min(r.nx - 1e-6, x / SECTOR - r.cx))
  const sz = Math.max(0, Math.min(r.nz - 1e-6, z / SECTOR - r.cz))
  const [i, j] = [Math.floor(sx), Math.floor(sz)]
  const tile = r.index[j * r.nx + i]!
  if (tile < 0) return facet(r.coarse, (j * 10 * (r.nx * 10 + 1)) + i * 10, r.nx * 10 + 1, 10, (sx - i) * 10, (sz - j) * 10)
  return facet(r.tiles, tile * TILE * TILE, TILE, TILE - 1, (sx - i) * 50, (sz - j) * 50)
}

/** Side of the ground cells in a sector (m). */
export function reliefStep(cx: number, cz: number): number {
  const r = current
  if (!r) return 0
  const [i, j] = [cx - r.cx, cz - r.cz]
  return i >= 0 && j >= 0 && i < r.nx && j < r.nz && r.index[j * r.nx + i]! >= 0 ? FINE_STEP : COARSE_STEP
}

let loading: Promise<void> | null = null
/** Fetched once, before the map is shown. A city without its relief still plays, flat. */
export function loadRelief(): Promise<void> {
  loading ??= fetch(`${import.meta.env.BASE_URL}relief/relief.bin`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.arrayBuffer()
    })
    .then((b) => setRelief(parseRelief(b)))
    .catch((e: unknown) => console.warn('No relief:', e))
  return loading
}
