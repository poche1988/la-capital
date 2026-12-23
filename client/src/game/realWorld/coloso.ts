import type { Box } from '../world/types'
import { buildCornerDoor, DEFAULT_CORNER_DOOR, tunnelStart, type CornerDoorConfig } from './cornerDoor'

/**
 * El Coloso (Estadio Marcelo Bielsa) blockout. Layout follows the supplied stand schematic:
 *  - North end: Popular Norte (Palomar) lower tier + Lionel Messi upper tier (2025).
 *  - South end: Popular Sur lower tier + Diego Maradona upper tier.
 *  - East side: Este baja + Maxi Rodriguez upper tier.
 *  - West side: Gerardo Tata Martino stand under La Visera roof, with pitch-level VIP boxes (2025).
 * The pitch runs north-south. EVERY MEASUREMENT BELOW IS AN ESTIMATE (see docs/PARK.md) except the pitch
 * (taken from the OSM pitch ring, about 105 x 70 m).
 */

export type Compass = 'north' | 'east' | 'south' | 'west'

const COMPASS_VECTORS: Readonly<Record<Compass, readonly [number, number]>> = {
  north: [0, -1],
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
}

export interface TierSpec {
  readonly steps: number
  /** Horizontal depth of one step, metres. */
  readonly run: number
  /** Height of one step, metres. */
  readonly rise: number
}

/**
 * Stepped silhouette of an upper tier, seen from the pitch: a tall central section plus descending architectural cuts
 * towards each end (mirrored). Widths are fractions of the stand's full span; dropRows is how many rows each cut loses
 * compared with the section before it. Every width and drop is independent, per stand.
 */
export interface Silhouette {
  readonly centerWidth: number
  readonly cuts: readonly { readonly width: number; readonly dropRows: number }[]
}

export interface UpperSection {
  /** Span interval, from a to b (stand-space span axis). */
  readonly a: number
  readonly b: number
  readonly steps: number
  /** 0 = central section, 1.. = cuts moving outwards. */
  readonly level: number
}

/** Horizontal sections of an upper tier: 1 + 2 x cuts. Without a silhouette the tier is one flat section. */
export function upperSections(upper: TierSpec, silhouette: Silhouette | undefined, half: number): UpperSection[] {
  if (!silhouette) return [{ a: -half, b: half, steps: upper.steps, level: 0 }]
  const cw = silhouette.centerWidth * half
  const out: UpperSection[] = [{ a: -cw, b: cw, steps: upper.steps, level: 0 }]
  let edge = cw
  let steps = upper.steps
  silhouette.cuts.forEach((cut, i) => {
    const last = i === silhouette.cuts.length - 1
    const next = last ? half : Math.min(half, edge + cut.width * half)
    steps = Math.max(2, steps - cut.dropRows)
    out.push({ a: edge, b: next, steps, level: i + 1 }, { a: -next, b: -edge, steps, level: i + 1 })
    edge = next
  })
  return out.sort((p, q) => p.a - q.a)
}

export interface StandSpec {
  /** Run-off between the pitch edge and the first step. */
  readonly margin: number
  /** Half-span along the stand, relative to the half-extent of the pitch along that axis. */
  readonly spanExtra: number
  readonly lower: TierSpec
  /** Concourse between tiers: its depth and its height above the lower tier's top. */
  readonly concourse?: { readonly depth: number; readonly raise: number }
  readonly upper?: TierSpec
  /** Buttress columns on the outer face of the upper tier, spacing in metres. */
  readonly buttressEvery?: number
  /** Stepped outline of the upper tier (see Silhouette). */
  readonly silhouette?: Silhouette
  /** Lettering painted on the stand, centred on its mid-line. */
  readonly signs?: {
    /** Over the lower tier (e.g. a year). */
    readonly lower?: string
    /** Big number over the upper tier. */
    readonly upper?: string
    /** Name band along the top of the upper tier. */
    readonly crown?: string
  }
}

/** Stand paint, configurable. Viewed from the pitch, every stand/tier is black on the left half and red on the right half. */
export const COLOSO_COLORS = { left: '#151515', right: '#C8102E', railing: '#5a5d63' } as const
const CONCRETE = '#9a9892'
const CONCRETE_OLD = '#85827b'
const RED_DARK = '#861c22'

export const COLOSO_STANDS: Readonly<Record<Compass, StandSpec>> = {
  north: {
    margin: 8,
    spanExtra: 6,
    lower: { steps: 15, run: 0.9, rise: 0.55 },
    concourse: { depth: 3, raise: 2 },
    upper: { steps: 26, run: 0.58, rise: 0.78 },
    buttressEvery: 10,
    // Messi: five sections, two cuts per end.
    silhouette: { centerWidth: 0.3, cuts: [{ width: 0.175, dropRows: 4 }, { width: 0.175, dropRows: 4 }] },
    signs: { lower: '1974', upper: '10', crown: 'LIONEL MESSI' },
  },
  south: {
    margin: 8,
    spanExtra: 1,
    lower: { steps: 17, run: 0.85, rise: 0.5 },
    concourse: { depth: 2, raise: 3 },
    upper: { steps: 22, run: 0.49, rise: 0.76 },
    buttressEvery: 14,
    signs: { upper: '10', crown: 'MARADONA' },
    // Maradona: five sections, two cuts per end.
    silhouette: { centerWidth: 0.3, cuts: [{ width: 0.175, dropRows: 3 }, { width: 0.175, dropRows: 3 }] },
  },
  east: {
    margin: 7,
    spanExtra: -6,
    lower: { steps: 17, run: 0.85, rise: 0.58 },
    concourse: { depth: 2.5, raise: 2.5 },
    upper: { steps: 24, run: 0.8, rise: 0.8 },
    buttressEvery: 12,
    // Maxi Rodriguez: seven sections, three cuts per end (one more than north and south).
    silhouette: {
      centerWidth: 0.25,
      cuts: [
        { width: 0.125, dropRows: 2 },
        { width: 0.125, dropRows: 2 },
        { width: 0.125, dropRows: 2 },
      ],
    },
  },
  west: {
    margin: 7,
    spanExtra: 2,
    lower: { steps: 13, run: 1.63, rise: 0.6 },
  },
}

/** Progressive corners of the continuous lower ring (fictional, configurable). */
export const COLOSO_CORNER = {
  /** Radius of the front face of the progressive turn, metres. */
  radius: 18,
  /** Wedge segments in each 90-degree turn (odd: the middle one holds the passage). */
  segments: 9,
  steps: 13,
  door: DEFAULT_CORNER_DOOR as CornerDoorConfig,
} as const
const DOOR_JAMB = '#a7a49c'

/** La Visera roof and VIP boxes (west side only). */
/**
 * Tata Martino stand with La Visera: a shallow bank of rows, then one continuous line of boxes (palcos) right at the top
 * of the rows, and the roof sitting directly on them. No void between the rows and the roof.
 */
export const COLOSO_WEST = {
  boxes: 22,
  boxDepth: 4,
  boxHeight: 1.9,
  /** Pitch-level VIP boxes in front of the first row. */
  pitchBoxes: 22,
  pitchBoxDepth: 2.6,
  pitchBoxHeight: 2.7,
  /** Distance from the pitch-side boundary to the pitch-level boxes. */
  pitchBoxOffset: 4.4,
  /** Roof slab, its underside colour, and how far it reaches over the top rows (towards the pitch) and behind the boxes. */
  roofThickness: 0.7,
  roofFrontOverhang: 10,
  roofBackOverhang: 5,
  /** Dark fascia band on the front edge of the roof, carrying the name. */
  fasciaHeight: 1.5,
  fasciaText: 'CLUB LA LEPRA  ·  ESTADIO EL COLOSO',
} as const

export interface ColosoContext {
  readonly yaw: number
  readonly halfLength: number
  readonly halfWidth: number
  readonly add: (list: Box[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) => void
  readonly collide: (x0: number, x1: number, y1: number, z0: number, z1: number) => void
  readonly solids: Box[]
  /** Box centred at local (x, z) with extents (sx, sz) along axes rotated by  about y. */
  readonly addRot: (list: Box[], x: number, z: number, y0: number, y1: number, sx: number, sz: number, localYaw: number, color: string) => void
  readonly collideRot: (x: number, z: number, y0: number, y1: number, hx: number, hz: number, localYaw: number) => void
  /** Lettering plane at pitch-local (x, y, z); facing is the plane normal's heading in the pitch frame (0 = local +z, pi/2 = local +x). */
  readonly sign: (s: { x: number; y: number; z: number; facing: number; tilt: number; width: number; height: number; text: string; spread: boolean; color: string }) => void
}

interface Axis {
  readonly axis: 'x' | 'z'
  readonly sign: 1 | -1
}

/** Which local pitch axis/direction points at each compass direction, from the pitch's yaw. */
export function compassAxes(yaw: number): Record<Compass, Axis> {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const out = {} as Record<Compass, Axis>
  for (const k of Object.keys(COMPASS_VECTORS) as Compass[]) {
    const [vx, vz] = COMPASS_VECTORS[k]
    const dx = vx * cos - vz * sin // dot with local +x (world dir (cos, -sin))
    const dz = vx * sin + vz * cos // dot with local +z (world dir (sin, cos))
    out[k] = Math.abs(dx) >= Math.abs(dz) ? { axis: 'x', sign: dx >= 0 ? 1 : -1 } : { axis: 'z', sign: dz >= 0 ? 1 : -1 }
  }
  return out
}

/** World (x, z) direction of a local axis. */
function worldDir(yaw: number, axis: 'x' | 'z', sign: 1 | -1): [number, number] {
  return axis === 'x' ? [sign * Math.cos(yaw), -sign * Math.sin(yaw)] : [sign * Math.sin(yaw), sign * Math.cos(yaw)]
}

/** Half-span of a stand's continuous lower ring. */
function ringSpan(side: Compass, ctx: ColosoContext): number {
  const S = COLOSO_STANDS
  if (side === 'north' || side === 'south') return ctx.halfWidth + S.east.margin - COLOSO_CORNER.radius
  return ctx.halfLength + S.north.margin - COLOSO_CORNER.radius
}

/** Paint of a stand along its span: black left half, red right half, as seen from the pitch looking at the stand. */
function standPaint(yaw: number, axis: 'x' | 'z', sign: 1 | -1): (t: number) => string {
  const [fx, fz] = worldDir(yaw, axis, sign)
  const [sx, sz] = worldDir(yaw, axis === 'x' ? 'z' : 'x', 1)
  const plusIsRight = sx * -fz + sz * fx > 0
  return (t) => ((t > 0.5) === plusIsRight ? COLOSO_COLORS.right : COLOSO_COLORS.left)
}

/** One corner of the lower ring: a progressive arc of segments turning from the end stand into the side stand, with a passage in the middle. */
function corner(ctx: ColosoContext, sx: 1 | -1, sz: 1 | -1, endSpec: StandSpec, sideSpec: StandSpec): void {
  const c = COLOSO_CORNER
  const door = c.door
  const me = endSpec.margin
  const ms = sideSpec.margin
  const [cxm, czm] = [sx * (ctx.halfLength + me - c.radius), sz * (ctx.halfWidth + ms - c.radius)]
  const dTheta = Math.PI / 2 / c.segments
  const endPaint = standPaint(ctx.yaw, 'x', sx)(sz > 0 ? 1 : 0)
  const sidePaint = standPaint(ctx.yaw, 'z', sz)(sx > 0 ? 1 : 0)
  const depthOf = (t: StandSpec): number => t.lower.steps * t.lower.run
  const topOf = (t: StandSpec): number => t.lower.steps * t.lower.rise
  const mid = Math.floor(c.segments / 2)

  for (let k = 0; k < c.segments; k++) {
    const phi = (k + 0.5) * dTheta
    const f = (k + 0.5) / c.segments
    const depth = depthOf(endSpec) + (depthOf(sideSpec) - depthOf(endSpec)) * f
    const total = topOf(endSpec) + (topOf(sideSpec) - topOf(endSpec)) * f
    const run = depth / c.steps
    const rise = total / c.steps
    const [rx, rz] = [sx * Math.cos(phi), sz * Math.sin(phi)]
    const [tx, tz] = [sz * Math.sin(phi), -sx * Math.cos(phi)]
    const angle = Math.atan2(rx, rz)
    const [ux, uz] = [cxm + c.radius * rx, czm + c.radius * rz]
    const half = (c.radius + depth) * Math.tan(dTheta / 2)
    const paint = k <= mid ? endPaint : sidePaint
    const place = (list: Box[], u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, color: string): void =>
      ctx.addRot(list, ux + ((u0 + u1) / 2) * tx + ((v0 + v1) / 2) * rx, uz + ((u0 + u1) / 2) * tz + ((v0 + v1) / 2) * rz, y0, y1, u1 - u0, v1 - v0, angle, color)
    const at = (u: number, v: number): [number, number] => [ux + u * tx + v * rx, uz + u * tz + v * rz]

    if (k !== mid) {
      for (let s = 0; s < c.steps; s++) place(ctx.solids, -half, half, 0, (s + 1) * rise, s * run, depth, paint)
      // Slices that follow the wedge, so a segment never reaches into the passage of the door next to it.
      const slice = 2
      for (let v = 0; v < depth; v += slice) {
        const v1 = Math.min(depth, v + slice)
        const [x, z] = at(0, (v + v1) / 2)
        ctx.collideRot(x, z, 0, total, (c.radius + v) * Math.tan(dTheta / 2), (v1 - v) / 2, angle)
      }
      continue
    }

    // Door segment: jambs and terraces on both sides, passage in the middle, terraces bridging over it.
    const gap = door.width / 2
    const jamb = gap + door.jambWidth
    for (let s = 0; s < c.steps; s++) {
      const v0 = s * run
      const top = (s + 1) * rise
      place(ctx.solids, -half, -jamb, 0, top, v0, depth, paint)
      place(ctx.solids, jamb, half, 0, top, v0, depth, paint)
      place(ctx.solids, -jamb, -gap, 0, top, v0, depth, DOOR_JAMB)
      place(ctx.solids, gap, jamb, 0, top, v0, depth, DOOR_JAMB)
      if (top > door.height) place(ctx.solids, -gap, gap, door.height, top, v0, depth, paint)
    }
    buildCornerDoor(place, ctx.solids, door, run, rise)
    for (const [a, b] of [[-half, -gap], [gap, half]] as const) {
      const [x, z] = at((a + b) / 2, depth / 2)
      ctx.collideRot(x, z, 0, total, (b - a) / 2, depth / 2, angle)
    }
    const v = tunnelStart(door, run, rise)
    const [lx, lz] = at(0, (v + depth) / 2)
    ctx.collideRot(lx, lz, door.height, total, gap, (depth - v) / 2, angle)
  }
}

export function colosoStands(ctx: ColosoContext): void {
  const axes = compassAxes(ctx.yaw)
  const { add, collide, solids } = ctx

  for (const side of Object.keys(COLOSO_STANDS) as Compass[]) {
    const spec = COLOSO_STANDS[side]
    const { axis, sign } = axes[side]
    const half = axis === 'x' ? ctx.halfLength : ctx.halfWidth
    const spanHalf = (axis === 'x' ? ctx.halfWidth : ctx.halfLength) + spec.spanExtra
    // The lower tier is one continuous ring: end stands run out through the corners, side stands stop at the end stands.
    const ringHalf = ringSpan(side, ctx)
    // Looking from the pitch at this stand, is the +span direction on the viewer's right? Then that half is red.
    const paint = standPaint(ctx.yaw, axis, sign)

    /** Box in stand space: depth measured outward from the pitch centre along the stand's axis, span along the stand. */
    const box = (d0: number, d1: number, y0: number, y1: number, s0: number, s1: number, color: string, list: Box[] = solids): void => {
      const [a, b] = sign > 0 ? [d0, d1] : [-d1, -d0]
      if (axis === 'z') add(list, s0, s1, y0, y1, a, b, color)
      else add(list, a, b, y0, y1, s0, s1, color)
    }
    const colliderBox = (d0: number, d1: number, y1: number, h: number = spanHalf): void => {
      const [a, b] = sign > 0 ? [d0, d1] : [-d1, -d0]
      if (axis === 'z') collide(-h, h, y1, a, b)
      else collide(a, b, y1, -h, h)
    }

    const tier = (t: TierSpec, startDepth: number, baseY: number, h: number): { endDepth: number; topY: number } => {
      const sections = Math.max(6, Math.round((h * 2) / 9)) * 2 // even, so the colour split falls on a section edge
      const endDepth = startDepth + t.steps * t.run
      for (let s = 0; s < t.steps; s++) {
        for (let k = 0; k < sections; k++) {
          const a = -h + ((2 * h) / sections) * k
          const b = -h + ((2 * h) / sections) * (k + 1)
          box(startDepth + s * t.run, endDepth, 0, baseY + (s + 1) * t.rise, a, b, paint((k + 0.5) / sections))
        }
      }
      return { endDepth, topY: baseY + t.steps * t.rise }
    }

    const start = half + spec.margin
    const low = tier(spec.lower, start, 0, ringHalf)
    colliderBox(start, low.endDepth, low.topY, ringHalf)
    // Railing line between pitch and first step.
    box(start - 0.4, start - 0.3, 0, 1.1, -ringHalf, ringHalf, COLOSO_COLORS.railing)
    let top = low.topY
    let end = low.endDepth

    if (spec.upper && spec.concourse) {
      const deckY = low.topY + spec.concourse.raise
      const deckEnd = low.endDepth + spec.concourse.depth
      // Concourse: a thin slab on columns over a dark void (not a solid block), with a rear wall and a front parapet.
      const slab = 1
      box(low.endDepth, deckEnd, deckY - slab, deckY, -spanHalf, spanHalf, CONCRETE_OLD)
      box(low.endDepth, deckEnd, 0, deckY - slab, -spanHalf, spanHalf, '#1b1b1c')
      for (let s = -spanHalf; s <= spanHalf; s += 6) {
        box(low.endDepth - 0.1, low.endDepth + 0.5, 0, deckY - slab, s - 0.3, s + 0.3, CONCRETE)
      }
      box(low.endDepth, low.endDepth + 0.15, deckY, deckY + 1.1, -spanHalf, spanHalf, COLOSO_COLORS.railing)
      const upperSpec = spec.upper
      const sections = upperSections(upperSpec, spec.silhouette, spanHalf)
      let up = { endDepth: deckEnd, topY: deckY }
      for (const sec of sections) {
        const t = { ...upperSpec, steps: sec.steps }
        const endDepth = deckEnd + t.steps * t.run
        const topY = deckY + t.steps * t.rise
        const pieces = Math.max(1, Math.ceil((sec.b - sec.a) / 9)) * (sec.a < 0 && sec.b > 0 ? 2 : 1) // even across the centre so the colour split is on an edge
        for (let st = 0; st < t.steps; st++) {
          for (let k = 0; k < pieces; k++) {
            const p0 = sec.a + ((sec.b - sec.a) / pieces) * k
            const p1 = sec.a + ((sec.b - sec.a) / pieces) * (k + 1)
            box(deckEnd + st * t.run, endDepth, 0, deckY + (st + 1) * t.rise, p0, p1, paint(((p0 + p1) / 2 + spanHalf) / (2 * spanHalf)))
          }
        }
        // Rear fascia of this section, in the club colours, and its exposed buttresses.
        box(endDepth, endDepth + 0.7, 0, topY + 1.2, sec.a, sec.b, CONCRETE)
        box(endDepth + 0.7, endDepth + 0.9, topY, topY + 1.2, sec.a, sec.b, RED_DARK)
        if (spec.buttressEvery) {
          const first = Math.ceil(sec.a / spec.buttressEvery) * spec.buttressEvery
          for (let sp = first; sp < sec.b - 0.01; sp += spec.buttressEvery) {
            if (sp - 0.6 < sec.a || sp + 0.6 > sec.b) continue
            box(endDepth + 0.9, endDepth + 2.4, 0, topY * 0.82, sp - 0.6, sp + 0.6, CONCRETE_OLD)
          }
        }
        // Keep collisions inside each stepped section instead of extending the centre out to the corners.
        const [a,b] = sign > 0 ? [low.endDepth, endDepth + .7] : [-endDepth - .7, -low.endDepth]
        if (axis === 'z') collide(sec.a, sec.b, topY, a, b)
        else collide(a, b, topY, sec.a, sec.b)
        if (sec.level === 0) up = { endDepth, topY }
      }

      top = up.topY
      end = up.endDepth + 0.9

      if (spec.signs) {
        const letters = '#f4f2ec'
        const centreWidth = (sections.find((x) => x.level === 0)?.b ?? spanHalf) * 2
        /** Plane lying on a tier's nose line, centred at span 0. t is the position along the tier in steps. */
        const onTier = (t: TierSpec, d0: number, y0: number, centre: number, frac: number, width: number, text: string, spread: boolean): void => {
          const theta = Math.atan2(t.rise, t.run)
          const mid = t.steps * centre
          const length = t.steps * Math.hypot(t.run, t.rise)
          const [d, y] = [d0 + mid * t.run - Math.sin(theta) * 0.3, y0 + (mid + 1) * t.rise + Math.cos(theta) * 0.3]
          const [x, z] = axis === 'x' ? [sign * d, 0] : [0, sign * d]
          const facing = axis === 'x' ? (-sign * Math.PI) / 2 : sign > 0 ? Math.PI : 0
          ctx.sign({ x, y, z, facing, tilt: Math.PI / 2 - theta, width, height: length * frac, text, spread, color: letters })
        }
        if (spec.signs.lower) onTier(spec.lower, start, 0, 0.5, 0.7, ringHalf * 2 * 0.92, spec.signs.lower, true)
        if (spec.signs.upper) onTier(spec.upper, deckEnd, deckY, 0.5, 0.64, Math.min(30, centreWidth * 0.9), spec.signs.upper, true)
        if (spec.signs.crown) {
          const bandH = 2.2
          box(up.endDepth - 0.5, up.endDepth + 0.7, up.topY, up.topY + bandH, -centreWidth / 2, centreWidth / 2, '#111111')
          const d = up.endDepth - 0.54
          const [x, z] = axis === 'x' ? [sign * d, 0] : [0, sign * d]
          const facing = axis === 'x' ? (-sign * Math.PI) / 2 : sign > 0 ? Math.PI : 0
          ctx.sign({ x, y: up.topY + bandH / 2, z, facing, tilt: 0, width: Math.min(34, centreWidth * 0.9), height: 1.3, text: spec.signs.crown, spread: false, color: letters })
        }
      }
    } else {
      box(end, end + 0.6, 0, top + 1, -ringHalf, ringHalf, CONCRETE)
      end += 0.6
    }

    if (side === 'west') {
      const w = COLOSO_WEST
      const span = ringHalf
      const d0 = end - 0.6 // the boxes start right where the rows end
      const d1 = d0 + w.boxDepth
      const boxTop = top + w.boxHeight
      // One line of boxes (palcos): dark frame, glass bays facing the pitch.
      box(d0, d1, top, boxTop, -span, span, '#23262b')
      colliderBox(d0, d1, boxTop, span)
      const bay = (span * 2) / w.boxes
      for (let i = 0; i < w.boxes; i++) {
        const s0 = -span + i * bay
        box(d0 - 0.06, d0 + 0.04, top + 0.35, boxTop - 0.35, s0 + 0.2, s0 + bay - 0.2, '#4f7d93')
      }
      box(d0 - 0.2, d0 + 0.1, top, top + 0.25, -span, span, '#3a3d44')
      // Pitch-level VIP boxes: dark frames with glass fronts.
      const v0 = ctx.halfWidth + w.pitchBoxOffset
      const v1 = v0 + w.pitchBoxDepth
      const vSpan = (ctx.halfLength * 2 * 0.8) / w.pitchBoxes
      const vStart = -ctx.halfLength * 0.8
      box(v0, v1, 0, w.pitchBoxHeight, vStart, vStart + vSpan * w.pitchBoxes, '#23262b')
      for (let i = 0; i < w.pitchBoxes; i++) {
        const s0 = vStart + i * vSpan
        box(v0 - 0.05, v0 + 0.05, 0.4, w.pitchBoxHeight - 0.3, s0 + 0.15, s0 + vSpan - 0.15, '#4f7d93')
      }
      box(v0 - 0.2, v1 + 0.2, w.pitchBoxHeight, w.pitchBoxHeight + 0.25, vStart - 0.2, vStart + vSpan * w.pitchBoxes + 0.2, '#3a3d44')
      // La Visera: flat roof sitting directly on the boxes, projecting forward over the top rows.
      const roofY = boxTop + 0.25
      const roofFront = d0 - w.roofFrontOverhang
      const roofBack = d1 + w.roofBackOverhang
      box(roofFront, roofBack, roofY, roofY + 0.35, -spanHalf, spanHalf, '#7a5640')
      box(roofFront, roofBack, roofY + 0.35, roofY + w.roofThickness, -spanHalf, spanHalf, '#8c8f95')
      box(roofFront - 0.25, roofFront, roofY - 0.2, roofY + w.fasciaHeight - 0.2, -spanHalf, spanHalf, '#141414')
      // White, radial-looking panel seams along La Visera.
      for (let i=0;i<=w.boxes;i++) {
        const s=-spanHalf+2*spanHalf*i/w.boxes
        box(roofFront,roofBack,roofY+w.roofThickness,roofY+w.roofThickness+.16,s-.08,s+.08,'#d5d4cf')
      }
      // Rear wall and a column line holding the back of the roof.
      box(d1, d1 + 0.6, 0, roofY, -spanHalf, spanHalf, CONCRETE)
      for (let sp = -spanHalf + 2; sp <= spanHalf; sp += 12) box(d1 + 0.6, d1 + 1.4, 0, roofY + 0.4, sp - 0.4, sp + 0.4, '#4a4d54')
      const fd = roofFront - 0.28
      const [fx, fz] = axis === 'x' ? [sign * fd, 0] : [0, sign * fd]
      const facing = axis === 'x' ? (-sign * Math.PI) / 2 : sign > 0 ? Math.PI : 0
      ctx.sign({ x: fx, y: roofY + (w.fasciaHeight - 0.2 - 0.2) / 2 + 0.0, z: fz, facing, tilt: 0, width: Math.min(60, spanHalf * 1.1), height: 0.8, text: w.fasciaText, spread: false, color: '#f4f2ec' })
    }
  }

  for (const sx of [-1, 1] as const)
    for (const sz of [-1, 1] as const) {
      const keys = Object.keys(axes) as Compass[]
      const endSide = keys.find((k) => axes[k].axis === 'x' && axes[k].sign === sx) ?? 'north'
      const sideSide = keys.find((k) => axes[k].axis === 'z' && axes[k].sign === sz) ?? 'east'
      corner(ctx, sx, sz, COLOSO_STANDS[endSide], COLOSO_STANDS[sideSide])
    }

  // Perimeter advertising boards (neutral, configurable branding goes here later).
  const bx = ctx.halfLength + 2.5
  const bz = ctx.halfWidth + 2.5
  const bh = 0.9
  add(solids, -bx, bx, 0, bh, -bz, -bz + 0.15, '#25262b')
  add(solids, -bx, bx, 0, bh, bz - 0.15, bz, '#25262b')
  add(solids, -bx, -bx + 0.15, 0, bh, -bz, bz, '#25262b')
  add(solids, bx - 0.15, bx, 0, bh, -bz, bz, '#25262b')

}
