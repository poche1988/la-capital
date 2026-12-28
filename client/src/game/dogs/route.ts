/** Short ways round houses for the dogs: a search on a small grid around them. */
export type Free = (x: number, z: number) => boolean

const CELL = 0.8
/** Cells looked at before settling for the closest one found. */
const LIMIT = 2200
const SPAN = 4096
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

/** Whether nothing stands on the straight line between two points. */
export function clear(ax: number, az: number, bx: number, bz: number, free: Free): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.35)
  for (let i = 1; i < n; i++) if (!free(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false
  return true
}

/** Points from a to b by the shortest way, or to the closest place that can be reached. */
export function route(ax: number, az: number, bx: number, bz: number, free: Free): [number, number][] {
  const [gx, gz] = [(bx - ax) / CELL, (bz - az) / CELL]
  const key = (i: number, j: number): number => (i + SPAN / 2) * SPAN + j + SPAN / 2
  const known = new Map<number, boolean>()
  const open = (i: number, j: number): boolean => {
    const k = key(i, j)
    let v = known.get(k)
    if (v === undefined) known.set(k, (v = free(ax + i * CELL, az + j * CELL)))
    return v
  }
  interface Cell { i: number; j: number; cost: number; total: number; from: Cell | null }
  const best = new Map<number, number>([[key(0, 0), 0]])
  const heap: Cell[] = [{ i: 0, j: 0, cost: 0, total: Math.hypot(gx, gz), from: null }]
  const push = (c: Cell): void => {
    let n = heap.push(c) - 1
    while (n > 0 && heap[(n - 1) >> 1]!.total > c.total) {
      heap[n] = heap[(n - 1) >> 1]!
      n = (n - 1) >> 1
    }
    heap[n] = c
  }
  const pop = (): Cell => {
    const [top, last] = [heap[0]!, heap.pop()!]
    if (!heap.length) return top
    let n = 0
    for (;;) {
      let k = 2 * n + 1
      if (k >= heap.length) break
      if (k + 1 < heap.length && heap[k + 1]!.total < heap[k]!.total) k++
      if (heap[k]!.total >= last.total) break
      heap[n] = heap[k]!
      n = k
    }
    heap[n] = last
    return top
  }
  let end = heap[0]!
  let near = Infinity
  for (let seen = 0; heap.length && seen < LIMIT; seen++) {
    const c = pop()
    const left = Math.hypot(gx - c.i, gz - c.j)
    if (left < near) [near, end] = [left, c]
    if (left < 1) break
    for (const [di, dj] of STEPS) {
      const [i, j] = [c.i + di, c.j + dj]
      if (!open(i, j) || (di && dj && !(open(c.i + di, c.j) && open(c.i, c.j + dj)))) continue
      const cost = c.cost + (di && dj ? Math.SQRT2 : 1)
      const k = key(i, j)
      if (cost >= (best.get(k) ?? Infinity)) continue
      best.set(k, cost)
      push({ i, j, cost, total: cost + Math.hypot(gx - i, gz - j), from: c })
    }
  }
  const out: [number, number][] = []
  for (let c: Cell | null = end; c?.from; c = c.from) out.push([ax + c.i * CELL, az + c.j * CELL])
  return out.reverse()
}
