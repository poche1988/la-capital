import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Quaternion, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Shapes of the paramotor, in the frame of the pilot: ground under the feet, looking towards +z. */
type P = readonly [number, number, number]
const UP = new Vector3(0, 1, 0)

function tint(g: BufferGeometry, color: string): BufferGeometry {
  const c = new Color(color)
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}
function rod(a: P, b: P, r: number, color: string, sides = 6): BufferGeometry {
  const from = new Vector3(...a)
  const along = new Vector3(...b).sub(from)
  const g = new CylinderGeometry(r, r, along.length(), sides, 1, true)
  g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()))
  return tint(g.translate(...from.addScaledVector(along, 0.5).toArray()), color)
}
const box = (at: P, size: P, color: string): BufferGeometry => tint(new BoxGeometry(...size).translate(...at), color)

/** Middle of the cage behind the pilot, and its radius. */
export const HUB: P = [0, 1.14, -0.44]
export const CAGE = 0.74
/** Where the risers of the wing hang from. */
export const RISERS: P = [0, 1.5, -0.08]

/** Cage with its net, engine, tank and harness. */
export function engine(): BufferGeometry {
  const [, y, z] = HUB
  const [steel, black, orange] = ['#c9ced3', '#1d1f22', '#e2571c']
  const parts = [
    tint(new TorusGeometry(CAGE, 0.018, 7, 44).translate(0, y, z - 0.05), steel),
    tint(new TorusGeometry(CAGE - 0.03, 0.01, 6, 44).translate(0, y, z + 0.12), steel),
    tint(new TorusGeometry(CAGE * 0.5, 0.006, 5, 30).translate(0, y, z + 0.1), steel),
  ]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    parts.push(rod([0.1 * c, y + 0.1 * s, z + 0.12], [CAGE * c, y + CAGE * s, z + 0.1], 0.009, steel), rod([CAGE * c, y + CAGE * s, z + 0.12], [CAGE * c, y + CAGE * s, z - 0.05], 0.009, steel))
  }
  // The net that keeps hands out of the propeller.
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const b = a + 1.15
    parts.push(rod([CAGE * Math.cos(a), y + CAGE * Math.sin(a), z + 0.11], [CAGE * Math.cos(b), y + CAGE * Math.sin(b), z + 0.11], 0.0025, black, 3))
  }
  parts.push(
    box([0, y - 0.03, z + 0.06], [0.2, 0.24, 0.16], '#8d9297'),
    box([0, y + 0.13, z + 0.05], [0.13, 0.11, 0.13], '#6d7277'),
    ...[0, 1, 2, 3].map((i) => box([0, y + 0.1 + i * 0.025, z + 0.05], [0.17, 0.008, 0.17], '#a9adb1')),
    rod([0.12, y - 0.02, z + 0.03], [0.26, y - 0.24, z + 0.02], 0.04, '#55585c', 10),
    rod([0, y, z + 0.02], [0, y, z - 0.07], 0.045, steel, 10),
    box([0, y - 0.42, z + 0.1], [0.36, 0.2, 0.17], '#e9e4d6'),
    box([0, y - 0.42, z + 0.19], [0.1, 0.08, 0.02], orange),
    // Harness: back, seat board and shoulder straps.
    box([0, y + 0.02, z + 0.24], [0.36, 0.62, 0.07], black),
    box([0, y - 0.3, z + 0.33], [0.38, 0.06, 0.26], black),
    ...[1, -1].flatMap((k) => [
      rod([k * 0.15, y + 0.33, z + 0.26], [k * 0.15, y + 0.28, z + 0.56], 0.02, orange),
      rod([k * 0.15, y + 0.28, z + 0.56], [k * 0.19, y - 0.22, z + 0.5], 0.018, orange),
      rod([k * 0.24, y + 0.16, z + 0.1], [k * 0.24, y + 0.2, z + 0.46], 0.013, steel),
    ]),
  )
  return mergeGeometries(parts)
}

export function propeller(): BufferGeometry {
  const parts: BufferGeometry[] = []
  for (const k of [1, -1])
    for (let i = 0; i < 6; i++) {
      const g = new BoxGeometry(0.105, 0.035 + 0.03 * Math.sin(((i + 1) / 7) * Math.PI), 0.009)
      g.rotateX(0.5 - i * 0.06).translate(k * (0.06 + i * 0.1), 0, 0)
      parts.push(tint(g, i === 5 ? '#e2571c' : '#2a2420'))
    }
  return mergeGeometries(parts)
}

const SPAN = 0.97
const RADIUS = 5.7
/** Height of the middle of the wing over the risers. */
const TOP = 6.3
const RIBS = 60
const ROWS = 11
const chordAt = (u: number): number => 2.65 * Math.sqrt(1 - 0.7 * u * u)

/** Point of the canopy: `u` −1…1 along the span, `s` 0…1 from the leading to the trailing edge, `off` from the chord. */
function skin(u: number, s: number, off: number): P {
  const a = u * SPAN
  const c = chordAt(u)
  const r = RADIUS + off * c
  return [Math.sin(a) * r, TOP - RADIUS + Math.cos(a) * r, (0.3 - s) * c]
}
const thickness = (s: number): number => 5 * 0.17 * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1036 * s ** 4)

/** The sunset of the coast across the span: white in the middle, then yellow, orange, magenta and violet. */
const BANDS = ['#fff6e6', '#ffc93c', '#ff8a2a', '#f0467a', '#c4168c', '#5b1f9c']
function bandAt(u: number): Color {
  const k = Math.max(0, (Math.abs(u) - 0.08) / 0.92) * (BANDS.length - 1)
  return new Color(BANDS[Math.min(BANDS.length - 1, Math.round(k))])
}

/** Ram-air wing with its cells, about the risers. */
export function canopy(): BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const index: number[] = []
  const loop = ROWS * 2
  for (let i = 0; i <= RIBS; i++) {
    const u = (i / RIBS) * 2 - 1
    // Every other row of vertices is a seam, pulled in between two swollen cells.
    const swell = i % 2 ? 1.16 : 0.92
    const tip = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 9))
    const color = bandAt(u)
    for (let j = 0; j < loop; j++) {
      const upper = j < ROWS
      const s = (upper ? j : loop - 1 - j) / (ROWS - 1)
      const t = thickness(s * s) * tip * swell
      pos.push(...skin(u, s * s * 0.35 + s * 0.65 - (s === 0 ? 0 : 0), upper ? t * 1.3 : -t * 0.45))
      const shade = (upper ? 1 : 0.82) * (i % 2 ? 1 : 0.86)
      // Mouths of the cells under the leading edge.
      const dark = !upper && s > 0.05 && s < 0.18
      col.push(...(dark ? [0.03, 0.03, 0.04] : [color.r * shade, color.g * shade, color.b * shade]))
    }
  }
  for (let i = 0; i < RIBS; i++)
    for (let j = 0; j < loop; j++) {
      const k = (j + 1) % loop
      const [a, b, c, d] = [i * loop + j, i * loop + k, (i + 1) * loop + j, (i + 1) * loop + k]
      index.push(a, b, d, a, d, c)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return level(g)
}

/** Suspension lines, gathered halfway down, and the risers. */
export function lines(): BufferGeometry {
  const out: BufferGeometry[] = []
  for (const side of [1, -1]) {
    const hand: P = [side * 0.24, 0, 0]
    for (const [row, s] of [0.1, 0.42, 0.74].entries()) {
      const foot: P = [hand[0], 0.42, 0.06 - row * 0.07]
      out.push(rod(hand, foot, 0.011, '#1d1f22', 4))
      for (const [k, us] of [[0.2, [0.06, 0.2, 0.34]], [0.62, [0.48, 0.63, 0.78, 0.92]]] as const) {
        const [kx, ky, kz] = skin(side * k, s, 0)
        const knot: P = [foot[0] + (kx - foot[0]) * 0.58, foot[1] + (ky - foot[1]) * 0.58, foot[2] + (kz - foot[2]) * 0.58]
        out.push(rod(foot, knot, 0.0045, '#e8e2d2', 3))
        for (const u of us) out.push(rod(knot, skin(side * u, s, -0.02), 0.0035, '#e8e2d2', 3))
      }
    }
  }
  return level(mergeGeometries(out))
}

/** The wing is wider than any slope: it is lifted as one piece, by the ground under the pilot. */
function level(g: BufferGeometry): BufferGeometry {
  g.setAttribute('aLift', new BufferAttribute(new Float32Array(g.getAttribute('position').count), 1))
  return g
}
