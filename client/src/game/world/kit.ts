import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, ShapeUtils, SRGBColorSpace, Vector2 } from 'three'
import { reliefStep } from '../../world/relief'
import { drape } from '../realWorld/drape'

/** Small buildings made of boxes and painted boards: one texture holds every board, so that each building is one mesh, or two if part of it is lit. */
export type Spot = readonly [x: number, z: number, yaw: number]
export type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void
interface Cell { readonly u0: number; readonly v0: number; readonly u1: number; readonly v1: number; readonly aspect: number }

/** Paints boards one after the other in rows of the same height. The first pixels stay white, for whatever is plainly coloured. */
export function boards(list: Readonly<Record<string, readonly [w: number, h: number, paint: Paint]>>, width: number, height: number): { map: CanvasTexture; cells: ReadonlyMap<string, Cell> } {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 16, 16)
  const cells = new Map<string, Cell>()
  let [x, y, row] = [20, 0, 0]
  for (const [name, [w, h, paint]] of Object.entries(list).sort((a, b) => b[1][1] - a[1][1])) {
    if (x + w > width) [x, y, row] = [0, y + row + 4, 0]
    if (y + h > height) throw new Error(`No room for the board ${name}`)
    g.save()
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x, y)
    paint(g, w, h)
    g.restore()
    cells.set(name, { u0: (x + 1) / width, u1: (x + w - 1) / width, v0: 1 - (y + h - 1) / height, v1: 1 - (y + 1) / height, aspect: w / h })
    x += w + 4
    row = Math.max(row, h)
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return { map, cells }
}

const tint = new Color()
const WHITE: Cell = { u0: 0.002, v0: 0.998, u1: 0.002, v1: 0.998, aspect: 1 }

export class Maker {
  private readonly p: number[] = []
  private readonly n: number[] = []
  private readonly c: number[] = []
  private readonly t: number[] = []
  private readonly cells: ReadonlyMap<string, Cell>
  constructor(cells: ReadonlyMap<string, Cell>) {
    this.cells = cells
  }

  /** Corners a, b, c, d counterclockwise from the lower left as seen from the front. */
  private quad(at: Spot, [a, b, c, d]: readonly (readonly [number, number, number])[], [nx, ny, nz]: readonly [number, number, number], color: string, cell: Cell): void {
    const [s, k] = [Math.sin(at[2]), Math.cos(at[2])]
    const { r, g, b: blue } = tint.set(color)
    const uv = [[cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1]] as const
    const v = [a!, b!, c!, d!]
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = v[i]!
      this.p.push(at[0] + x * k + z * s, y, at[1] - x * s + z * k)
      this.n.push(nx * k + nz * s, ny, -nx * s + nz * k)
      this.c.push(r, g, blue)
      this.t.push(...uv[i]!)
    }
  }
  box(at: Spot, x: number, y: number, z: number, w: number, h: number, d: number, color: string): this {
    const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2]
    this.quad(at, [[a, c, g], [b, c, g], [b, e, g], [a, e, g]], [0, 0, 1], color, WHITE)
    this.quad(at, [[b, c, f], [a, c, f], [a, e, f], [b, e, f]], [0, 0, -1], color, WHITE)
    this.quad(at, [[b, c, g], [b, c, f], [b, e, f], [b, e, g]], [1, 0, 0], color, WHITE)
    this.quad(at, [[a, c, f], [a, c, g], [a, e, g], [a, e, f]], [-1, 0, 0], color, WHITE)
    this.quad(at, [[a, e, g], [b, e, g], [b, e, f], [a, e, f]], [0, 1, 0], color, WHITE)
    this.quad(at, [[a, c, f], [b, c, f], [b, c, g], [a, c, g]], [0, -1, 0], color, WHITE)
    return this
  }
  /** A board looking towards +z of `at`, or a plain panel without a name; `turn` spins it around its own middle. */
  board(at: Spot, x: number, y: number, z: number, w: number, h: number, name = '', color = '#ffffff', turn = 0): this {
    const [s, c] = [Math.sin(at[2]), Math.cos(at[2])]
    const own: Spot = [at[0] + x * c + z * s, at[1] - x * s + z * c, at[2] + turn]
    this.quad(own, [[-w / 2, y - h / 2, 0], [w / 2, y - h / 2, 0], [w / 2, y + h / 2, 0], [-w / 2, y + h / 2, 0]], [0, 0, 1], color, this.cells.get(name) ?? WHITE)
    return this
  }
  /** Canvas on a frame: from the wall at `y` down by `drop` over `depth` metres, in stripes of two colours, with a hem. */
  awning(at: Spot, x: number, y: number, z: number, w: number, depth: number, drop: number, [one, two]: readonly [string, string]): this {
    const n = one === two ? 1 : Math.max(3, Math.round(w / 0.45) | 1)
    const l = Math.hypot(depth, drop)
    for (let i = 0; i < n; i++) {
      const [a, b, c] = [x - w / 2 + (w * i) / n, x - w / 2 + (w * (i + 1)) / n, i % 2 ? two : one]
      const [y1, z1] = [y - drop, z + depth]
      this.quad(at, [[a, y1, z1], [b, y1, z1], [b, y, z], [a, y, z]], [0, depth / l, drop / l], c, WHITE)
      this.quad(at, [[b, y1, z1], [a, y1, z1], [a, y, z], [b, y, z]], [0, -depth / l, -drop / l], c, WHITE)
      this.quad(at, [[a, y1 - 0.2, z1], [b, y1 - 0.2, z1], [b, y1, z1], [a, y1, z1]], [0, 0, 1], c, WHITE)
      this.quad(at, [[b, y1 - 0.2, z1], [a, y1 - 0.2, z1], [a, y1, z1], [b, y1, z1]], [0, 0, -1], c, WHITE)
    }
    return this
  }
  aspect(name: string): number {
    return this.cells.get(name)?.aspect ?? 1
  }
  /** A flat outline, seen from above or from below. */
  slab(ring: readonly number[], y: number, color: string, up = true): this {
    const pts = Array.from({ length: ring.length / 2 }, (_, i) => new Vector2(ring[i * 2]!, ring[i * 2 + 1]!))
    const { r, g, b } = tint.set(color)
    for (const [i, j, k] of ShapeUtils.triangulateShape(pts, []) as [number, number, number][]) {
      const [a, q, w] = [pts[i]!, pts[j]!, pts[k]!]
      const facesUp = (q.y - a.y) * (w.x - a.x) - (q.x - a.x) * (w.y - a.y) > 0
      for (const v of facesUp === up ? [a, q, w] : [a, w, q]) {
        this.p.push(v.x, y, v.y)
        this.n.push(0, up ? 1 : -1, 0)
        this.c.push(r, g, b)
        this.t.push(WHITE.u0, WHITE.v0)
      }
    }
    return this
  }
  /** `draped`: cut along the cells of the ground, for what lies on it. */
  geometry(draped = false): BufferGeometry {
    let arrays = [this.p, this.n, this.c, this.t].map((a) => new Float32Array(a))
    if (draped) arrays = drape({ arrays, sizes: [3, 3, 3, 2] }, reliefStep) as Float32Array<ArrayBuffer>[]
    const g = new BufferGeometry()
    ;(['position', 'normal', 'color', 'uv'] as const).forEach((name, i) => g.setAttribute(name, new Float32BufferAttribute(arrays[i]!, i === 3 ? 2 : 3)))
    g.computeBoundingSphere()
    return g
  }
}

/** Sides of an outline as spots in their middle that look outwards, with their length. */
export function sides(ring: readonly number[]): { at: Spot; length: number }[] {
  const n = ring.length / 2
  let turn = 0
  for (let i = 0; i < n; i++) turn += ring[i * 2]! * ring[((i + 1) % n) * 2 + 1]! - ring[((i + 1) % n) * 2]! * ring[i * 2 + 1]!
  return Array.from({ length: n }, (_, i) => {
    const [x, z, u, v] = [ring[i * 2]!, ring[i * 2 + 1]!, ring[((i + 1) % n) * 2]!, ring[((i + 1) % n) * 2 + 1]!]
    const o = Math.sign(turn)
    return { at: [(x + u) / 2, (z + v) / 2, Math.atan2((v - z) * o, -(u - x) * o)] as const, length: Math.hypot(u - x, v - z) }
  })
}
