import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Matrix4, Path, Shape } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Procedural bodies for the 4x4 and the pickup, in the style of the hand-made hatchback: a side silhouette (z forward,
 * y up) with wheel arches, extruded across the width with a rounded bevel. Glass is a slightly wider extrusion of the
 * window band, so it shows on both sides and as the windscreen. The cabin is cut out of the silhouette behind the side
 * windows, so the driver shows through the glass. Pillars, bumpers, grille and lamps are boxes.
 * Car frame: ground at y = 0, nose towards +z.
 */
export interface BodyGeometry {
  readonly paint: BufferGeometry
  readonly glass: BufferGeometry
  readonly trim: BufferGeometry
  readonly front: BufferGeometry
  readonly rear: BufferGeometry
}

type P = readonly [number, number]

const BEVEL = 0.05

/** Extrudes a (z, y) outline across x, centred, `width` wide including the bevel; `hole` is cut right through. */
function extrude(points: readonly P[], width: number, bevel = BEVEL, hole?: readonly P[]): BufferGeometry {
  const shape = new Shape()
  shape.moveTo(points[0]![0], points[0]![1])
  for (const [u, v] of points.slice(1)) shape.lineTo(u, v)
  shape.closePath()
  if (hole) {
    const h = new Path()
    h.moveTo(hole[0]![0], hole[0]![1])
    for (const [u, v] of hole.slice(1)) h.lineTo(u, v)
    h.closePath()
    shape.holes.push(h)
  }
  const depth = Math.max(0.01, width - 2 * bevel)
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2, curveSegments: 4 })
  // Shape (u, v, d) -> car frame (x, y, z) = (width/2 - d, v, u): a proper rotation, so faces keep their winding.
  g.applyMatrix4(new Matrix4().set(0, 0, -1, depth / 2, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  return g.toNonIndexed()
}

/** Bottom edge from rear to front, rising over each wheel arch. */
function underside(rear: number, front: number, y: number, arches: readonly [number, number][]): P[] {
  const pts: P[] = [[rear, y]]
  for (const [cz, r] of arches) {
    const cy = y + 0.04
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI - (i / 8) * Math.PI
      pts.push([cz + r * Math.cos(a), cy + r * Math.sin(a)])
    }
  }
  pts.push([front, y])
  return pts
}

/** A pillar: a slim upright on each flank (not across the cabin). */
function pillar(width: number, h: number, d: number, y: number, z: number): BufferGeometry[] {
  return [box(0.07, h, d, width / 2, y, z), box(0.07, h, d, -width / 2, y, z)]
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, rotX = 0): BufferGeometry {
  const g = new BoxGeometry(w, h, d)
  if (rotX) g.rotateX(rotX)
  return g.translate(x, y, z).toNonIndexed()
}

function lamp(r: number, x: number, y: number, z: number): BufferGeometry {
  return new CylinderGeometry(r, r, 0.06, 14).rotateX(Math.PI / 2).translate(x, y, z).toNonIndexed()
}

const merge = (parts: BufferGeometry[]): BufferGeometry => {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
  g.computeVertexNormals()
  return g
}

/** Boxy short-wheelbase 4x4: upright windscreen, flat roof, side step, spare wheel mount, roof rails. */
export function jeepBody(): BodyGeometry {
  const W = 1.86
  const outline: P[] = [
    ...underside(-1.98, 1.98, 0.42, [
      [-1.25, 0.5],
      [1.25, 0.5],
    ]),
    [2.02, 1.12],
    [1.92, 1.22],
    [0.78, 1.27],
    [0.6, 1.96],
    [-1.86, 1.98],
    [-1.98, 1.88],
  ]
  const glassBand: P[] = [
    [-1.74, 1.34],
    [0.77, 1.34],
    [0.615, 1.9],
    [-1.74, 1.9],
  ]
  const cabin: P[] = [
    [-1.72, 1.38],
    [0.67, 1.38],
    [0.55, 1.86],
    [-1.72, 1.86],
  ]
  const paint = merge([
    extrude(outline, W, BEVEL, cabin),
    // B and C pillars over the glass band.
    ...pillar(W - 0.02, 0.6, 0.13, 1.62, -0.42),
    ...pillar(W - 0.02, 0.6, 0.16, 1.62, -1.32),
  ])
  const glass = merge([extrude(glassBand, W + 0.03, 0.01), box(1.3, 0.42, 0.04, 0, 1.6, -1.995)])
  const trim = merge([
    box(W + 0.12, 0.2, 0.2, 0, 0.55, 2.06), // front bumper
    box(W + 0.12, 0.2, 0.2, 0, 0.55, -2.06), // rear bumper
    box(1.05, 0.42, 0.04, 0, 0.88, 2.03), // grille
    box(W + 0.18, 0.06, 1.25, 0, 0.47, 0), // side steps
    box(0.06, 0.07, 2.4, 0.72, 2.03, -0.6), // roof rails
    box(0.06, 0.07, 2.4, -0.72, 2.03, -0.6),
    box(1.5, 0.05, 0.06, 0, 2.05, 0.4),
    box(1.5, 0.05, 0.06, 0, 2.05, -1.6),
    box(W + 0.14, 0.09, 1.0, 0, 0.98, 1.25), // fender flares
    box(W + 0.14, 0.09, 1.0, 0, 0.98, -1.25),
    new CylinderGeometry(0.4, 0.4, 0.24, 16).rotateX(Math.PI / 2).translate(0, 1.1, -2.16).toNonIndexed(), // spare wheel
  ])
  const front = merge([lamp(0.13, 0.66, 0.96, 2.04), lamp(0.13, -0.66, 0.96, 2.04)])
  const rear = merge([box(0.14, 0.26, 0.05, 0.8, 1.0, -2.0), box(0.14, 0.26, 0.05, -0.8, 1.0, -2.0)])
  return { paint, glass, trim, front, rear }
}

/** Double-cab-less work pickup: long hood, cab, covered bed (tonneau), chunky bumpers. */
export function pickupBody(): BodyGeometry {
  const W = 1.86
  const outline: P[] = [
    ...underside(-2.56, 2.56, 0.38, [
      [-1.55, 0.47],
      [1.65, 0.47],
    ]),
    [2.6, 1.0],
    [2.46, 1.1],
    [1.0, 1.16],
    [0.6, 1.78],
    [-0.52, 1.8],
    [-0.62, 1.72],
    [-0.62, 1.1],
    [-2.56, 1.1],
  ]
  const glassBand: P[] = [
    [-0.5, 1.22],
    [0.98, 1.22],
    [0.615, 1.74],
    [-0.5, 1.74],
  ]
  const cabin: P[] = [
    [-0.46, 1.26],
    [0.86, 1.26],
    [0.58, 1.7],
    [-0.46, 1.7],
  ]
  const paint = merge([extrude(outline, W, BEVEL, cabin)])
  const glass = merge([extrude(glassBand, W + 0.03, 0.01), box(1.2, 0.36, 0.04, 0, 1.46, -0.64)])
  const trim = merge([
    box(W + 0.14, 0.22, 0.22, 0, 0.5, 2.62),
    box(W + 0.14, 0.22, 0.22, 0, 0.5, -2.62),
    box(1.15, 0.34, 0.04, 0, 0.8, 2.6),
    box(W - 0.06, 0.03, 1.86, 0, 1.115, -1.6), // tonneau cover
    box(W + 0.16, 0.08, 1.05, 0, 0.92, 1.65),
    box(W + 0.16, 0.08, 1.05, 0, 0.92, -1.55),
  ])
  const front = merge([box(0.32, 0.16, 0.05, 0.66, 0.9, 2.6), box(0.32, 0.16, 0.05, -0.66, 0.9, 2.6)])
  const rear = merge([box(0.12, 0.34, 0.05, 0.84, 0.86, -2.6), box(0.12, 0.34, 0.05, -0.84, 0.86, -2.6)])
  return { paint, glass, trim, front, rear }
}

let cache: { jeep: BodyGeometry; pickup: BodyGeometry } | null = null

/** Built once and shared by every car of that kind. */
export function bodies(): { jeep: BodyGeometry; pickup: BodyGeometry } {
  cache ??= { jeep: jeepBody(), pickup: pickupBody() }
  return cache
}
