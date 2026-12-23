/** Small pure 2D helpers on flat [x0, z0, x1, z1, ...] arrays. */

export function pointInRing(ring: readonly number[], x: number, z: number): boolean {
  let inside = false
  const n = ring.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi, xj, zj] = [ring[i * 2] ?? 0, ring[i * 2 + 1] ?? 0, ring[j * 2] ?? 0, ring[j * 2 + 1] ?? 0]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Douglas–Peucker simplification of an open polyline or ring (tolerance in metres). */
export function simplify(points: readonly number[], tolerance: number): number[] {
  const n = points.length / 2
  if (n <= 2) return [...points]
  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length > 0) {
    const [a, b] = stack.pop() ?? [0, 0]
    const [ax, az, bx, bz] = [points[a * 2] ?? 0, points[a * 2 + 1] ?? 0, points[b * 2] ?? 0, points[b * 2 + 1] ?? 0]
    const [dx, dz] = [bx - ax, bz - az]
    const len = Math.hypot(dx, dz)
    let [best, bestD] = [-1, tolerance]
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = [points[i * 2] ?? 0, points[i * 2 + 1] ?? 0]
      const d = len > 1e-9 ? Math.abs(dx * (az - pz) - dz * (ax - px)) / len : Math.hypot(px - ax, pz - az)
      if (d > bestD) [best, bestD] = [i, d]
    }
    if (best >= 0) {
      keep[best] = 1
      stack.push([a, best], [best, b])
    }
  }
  const out: number[] = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i * 2] ?? 0, points[i * 2 + 1] ?? 0)
  return out
}

/**
 * Sutherland–Hodgman clip of a ring against an axis-aligned rectangle. Works for concave rings too (the result may
 * contain zero-width bridges along the rectangle edge, which triangulate to nothing).
 */
export function clipRing(ring: readonly number[], x0: number, z0: number, x1: number, z1: number): number[] {
  let pts = ring
  const edges: [(x: number, z: number) => boolean, (ax: number, az: number, bx: number, bz: number) => [number, number]][] = [
    [(x) => x >= x0, (ax, az, bx, bz) => [x0, az + ((bz - az) * (x0 - ax)) / (bx - ax)]],
    [(x) => x <= x1, (ax, az, bx, bz) => [x1, az + ((bz - az) * (x1 - ax)) / (bx - ax)]],
    [(_x, z) => z >= z0, (ax, az, bx, bz) => [ax + ((bx - ax) * (z0 - az)) / (bz - az), z0]],
    [(_x, z) => z <= z1, (ax, az, bx, bz) => [ax + ((bx - ax) * (z1 - az)) / (bz - az), z1]],
  ]
  for (const [inside, cut] of edges) {
    const out: number[] = []
    const n = pts.length / 2
    for (let i = 0; i < n; i++) {
      const [ax, az] = [pts[i * 2] ?? 0, pts[i * 2 + 1] ?? 0]
      const j = (i + 1) % n
      const [bx, bz] = [pts[j * 2] ?? 0, pts[j * 2 + 1] ?? 0]
      const [ia, ib] = [inside(ax, az), inside(bx, bz)]
      if (ia) out.push(ax, az)
      if (ia !== ib) out.push(...cut(ax, az, bx, bz))
    }
    pts = out
    if (pts.length < 6) return []
  }
  return pts
}

export function ringArea(ring: readonly number[]): number {
  let sum = 0
  const n = ring.length / 2
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    sum += (ring[i * 2] ?? 0) * (ring[j * 2 + 1] ?? 0) - (ring[j * 2] ?? 0) * (ring[i * 2 + 1] ?? 0)
  }
  return Math.abs(sum) / 2
}

export function round1(values: readonly number[]): number[] {
  return values.map((v) => Math.round(v * 10) / 10)
}
