/** South, west, north, east in degrees. */
export type Box = [number, number, number, number]

export const bboxText = (box: Box): string => box.map((v) => v.toFixed(5)).join(',')

export function quadrants([s, w, n, e]: Box): Box[] {
  const lat = (s + n) / 2
  const lon = (w + e) / 2
  return [[s, w, lat, lon], [s, lon, lat, e], [lat, w, n, lon], [lat, lon, n, e]]
}

/** Resume a split download at its leaves, including partially cached quadrants. Prefer a cached parent. */
export function tilePlan(box: Box, cached: (b: Box) => boolean, depth = 0): { box: Box; depth: number }[] {
  if (cached(box) || depth >= 2) return [{ box, depth }]
  const children = quadrants(box).flatMap((child) => tilePlan(child, cached, depth + 1))
  return children.some((t) => cached(t.box)) ? children : [{ box, depth }]
}

/** Keep output order deterministic even when two downloads finish in the opposite order. */
export async function downloadPairs<T, R>(items: T[], load: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  let next = 0
  let failed = false
  async function run() {
    while (next < items.length && !failed) {
      const i = next++
      try {
        results[i] = await load(items[i]!, i)
      } catch (err) {
        failed = true
        throw err
      }
    }
  }
  await Promise.all([run(), run()])
  return results
}
