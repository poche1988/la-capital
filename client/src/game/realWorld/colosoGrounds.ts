import { ShapeUtils, Vector2 } from 'three'
import { COLOSO_ID } from './coloso'
import { stadiumFrame, type P2 } from './stadiumKit'

/** What the modelled club changes in the baked park (public/park/layout.json): paving, car parks, trees, old shells. */
interface ParkLayout {
  footprints: number[][]
  layers: Record<string, number[]>
  models: Record<string, number[]>
  tree: [number, number, number, number, number][]
}
/** The surveyed pitch, as the world index carries it. */
export const COLOSO_SITE = { id: COLOSO_ID, x: -2899.85, z: 923.8, pitch: [-2936.1, 872.4, -2866.6, 870.4, -2863.6, 975.2, -2933.1, 977.2] }

/** Concrete between the stands and the fences, metres in the ground frame of coloso.ts. */
export const PAVING: readonly (readonly P2[])[] = [
  // Behind the Messi tier, from the arena to the seven-a-side pitch.
  [[-71, 124.6], [-58, 124.4], [-50.6, 124.4], [-43.6, 131], [-19.1, 129.3], [10.9, 125.4], [28.1, 122.6], [71.2, 110.9], [71.2, 106.2], [41, 106.2], [41, 83.2], [71, 82.8], [81.3, 82.8], [81.3, 64.2], [62, 61], [52, 70], [42, 75.5], [-42, 77], [-55, 74], [-67, 66], [-71.4, 63.6], [-71.5, 74], [-61.2, 74.2], [-61, 114.6], [-71, 114.6]],
  // Forecourt of the main entrance, out to the pavement.
  [[-71, 124.4], [-58, 124.2], [-50.6, 124.2], [-43.6, 130.9], [-45, 131.9], [-58, 132], [-71, 131.4]],
  // Between the Visera, the pools and Avenida Infante.
  [[-74, 48], [-73.6, 55], [-71.2, 63.6], [-103, 63.7], [-137.4, 62], [-137.6, 59.6], [-79.7, 58.9], [-79.2, 11.6], [-79.2, -20.2], [-100.1, -20.2], [-100.1, -5], [-122.2, -8.8], [-117.4, -15.4], [-108.4, -27], [-101, -36], [-92.4, -44.7], [-84, -51.8], [-76.6, -58], [-68, -64.8], [-70, -58], [-73, -53], [-74, -46]],
  // Around the pools and the basketball court.
  [[-137.5, 59.4], [-79.8, 58.8], [-79.3, 11.8], [-100.2, 11.4], [-100.2, -4.9], [-122.4, -8.7], [-125.3, -3], [-130.8, 7.4], [-132.5, 11.9], [-135.9, 21.2], [-138.2, 38.2]],
  // Under the stands, over the strips the baked concrete left free for footpaths.
  [[-76.6, -58], [-60, -70.4], [-42, -82], [-16, -89.4], [18, -89.4], [38, -84], [52, -75], [63, -63], [64, -47], [42.4, -47], [42.4, -55.4], [-43.2, -55.4], [-43.2, -47], [-76, -47]],
  [[-76, -47.2], [-43.2, -47.2], [-43.2, 55], [-76, 55]],
  [[42.4, -47.2], [64, -47.2], [64, 62], [42.4, 62]],
  [[-74, 54.8], [64, 54.8], [62, 64], [42, 76], [-42, 77.4], [-66, 67]],
  // Under and behind the Maxi Rodríguez tier.
  [[62, 60], [81.2, 63.8], [81.2, 52], [81.2, 28.9], [82.7, 28.7], [82.7, 21.8], [119.5, 22.1], [111.4, 14.3], [99.3, -0.2], [90.6, -13.2], [82.9, -27.1], [73.5, -46.7], [62.4, -47]],
]
export const PARKING: readonly (readonly P2[])[] = [
  [[81.4, 52], [152.6, 52.9], [140.6, 39.6], [119.5, 22.3], [82.8, 21.9], [82.8, 28.8], [81.3, 29]],
  [[-137.5, 62.2], [-103, 63.8], [-106, 66], [-109.9, 66.6], [-113.6, 71.6], [-120.7, 71.6], [-120.7, 76.7], [-111.3, 76.8], [-111.1, 114.9], [-116.8, 110.4], [-123.9, 101.4], [-130.6, 90], [-134.6, 79.6]],
]
/** Trees the new buildings took: the Messi tier and its yard, the stairs, the boundary of the small arena. */
const CLEARED: readonly (readonly [e0: number, e1: number, n0: number, n1: number])[] = [
  [-70, 71, 60, 113], [-112, -74, -24, 64], [60, 88, -50, 64], [-72, -40, 110, 136], [41, 71, 83, 107], [90, 113, 52, 65],
]

/** Date palms on both pavements of Avenida Infante, where the avenue passes behind the Visera and the south end. */
const AVENUE: readonly P2[] = [[-9, -105.6], [-24.2, -99.8], [-47.6, -91.2], [-70.9, -79.6], [-86.3, -69], [-112.7, -45.2], [-135.3, -17.8], [-146.7, 3.5], [-151.9, 19.9]]
export function avenuePalms(): P2[] {
  const out: P2[] = []
  let left = 6
  for (let i = 1; i < AVENUE.length; i++) {
    const [a, b] = [AVENUE[i - 1]!, AVENUE[i]!]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [d, s]: [P2, P2] = [[(b[0] - a[0]) / l, (b[1] - a[1]) / l], [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]]
    for (; left < l; left += 8.2) for (const o of [-8.4, 8.4]) out.push([a[0] + d[0] * left + s[0] * o, a[1] + d[1] * left + s[1] * o])
    left -= l
  }
  // Clear of the crossings and of the gates.
  const gates: readonly P2[] = [[-72, -66], [-103, -38], [-123, -12], [-75.5, -86.9], [-60, -75], [2, -108]]
  return out.filter((p) => !gates.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 5.5))
}

const contains = (ring: readonly P2[], [x, y]: P2): boolean => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i]!, ring[j]!]
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

export function clubLayout<T extends ParkLayout>(layout: T): T {
  const { toWorld, toLocal } = stadiumFrame(COLOSO_SITE)
  const triangles = (rings: readonly (readonly P2[])[]): number[] =>
    rings.flatMap((ring) => {
      const pts = ring.map(([e, n]) => new Vector2(e, n))
      return ShapeUtils.triangulateShape(pts, []).flatMap((t) => t.flatMap((i) => {
        const [x, , z] = toWorld(ring[i!]![0], 0, ring[i!]![1])
        return [x, z]
      }))
    })
  const paved = [...PAVING, ...PARKING]
  /** Old surfaces inside the club would lie on top of the new ground. */
  const without = (coords: readonly number[]): number[] => {
    const out: number[] = []
    for (let i = 0; i + 5 < coords.length; i += 6) {
      const c = toLocal((coords[i]! + coords[i + 2]! + coords[i + 4]!) / 3, (coords[i + 1]! + coords[i + 3]! + coords[i + 5]!) / 3)
      if (!paved.some((ring) => contains(ring, c))) out.push(...coords.slice(i, i + 6))
    }
    return out
  }
  const { Tower: _, ...models } = layout.models
  const layers = { ...layout.layers }
  for (const name of ['paths', 'walk', 'tiles']) if (layers[name]) layers[name] = without(layers[name])
  layers.apron = [...(layers.apron ?? []), ...triangles(PAVING)]
  layers.parking = triangles(PARKING)
  // The shells of the covered arena, its wings and the pool building now stand in the stadium's own model.
  const inClub = (ring: readonly number[]): boolean => {
    const [e, n] = toLocal(ring[0]!, ring[1]!)
    return e > -125 && e < -60 && n > -25 && n < 126
  }
  const tree = layout.tree.filter(([x, z]) => {
    const [e, n] = toLocal(x, z)
    return !CLEARED.some(([e0, e1, n0, n1]) => e > e0 && e < e1 && n > n0 && n < n1) && !(Math.hypot(e, n) < 130 && avenuePalms().some((p) => Math.hypot(p[0] - e, p[1] - n) < 3.5))
  })
  avenuePalms().forEach(([e, n], i) => {
    const [x, , z] = toWorld(e, 0, n)
    tree.push([x, z, 2, 3.4, (i * 1.7) % 6.2])
  })
  // The palm by the pools that shows on every aerial photograph.
  for (const [e, n] of [[-84.5, 19.5], [-128, 21]] as const) {
    const [x, , z] = toWorld(e, 0, n)
    tree.push([x, z, 2, 3.4, 1.2])
  }
  return { ...layout, footprints: layout.footprints.filter((r) => !inClub(r)), layers, models, tree }
}
/** Meshes of the baked park that the club's own model replaces. */
export const replaced = (name: string): boolean => name.startsWith('Arena') || name.startsWith('Natatorium') || name === 'Tower' || name.startsWith('Castagnino') || name.startsWith('Marc')
