import { Builder, makeKit, type P2, type P3, type UV } from './stadiumKit'
import type { StadiumInfo } from './types'

/** Colours, signs and building helpers shared by El Coloso (coloso.ts) and the club around it (colosoClub.ts). */
export const PAINT = {
  red: '#b5232d', bright: '#c72f3a', deep: '#861a22', black: '#1b1c20', soot: '#2b2d32', concrete: '#98958c', precast: '#b0aea6',
  white: '#e4e3de', roof: '#bfbeb7', steel: '#c9cdd0', bronze: '#5b4a40', glass: '#27323a',
} as const

/** Boards and lettering outside the bowl: x, y, width and height in their own atlas, 2048 x 1024. */
export const SIGN_ATLAS = { width: 2048, height: 1024 } as const
export const DOORS = ['1A', '1B', '1C', '1D', '2', '3', '4A', '4B', '5', '7', '7A', '7B', '8', '9'] as const
const SIGN_SIZES: readonly (readonly [string, number, number])[] = [
  ['roof', 1536, 60], ['fascia', 2040, 40], ['strip', 2040, 44],
  ['gate', 512, 200], ['shield', 200, 240], ['micro', 620, 390], ['bar', 512, 84], ['shop', 256, 60], ['tickets', 256, 60], ['members', 256, 60], ['kiosk', 256, 60],
  ...['4', '3', '2', '1'].map((k) => ['window' + k, 90, 220] as const), ['bannerRed', 120, 300], ['bannerBlack', 120, 300], ['poster', 240, 150], ['populares', 256, 50], ['shoulder', 200, 44],
  ...DOORS.map((d) => ['door' + d, 72, 72] as const),
]
export const SIGNS: ReadonlyMap<string, readonly [x: number, y: number, w: number, h: number]> = (() => {
  const out = new Map<string, readonly [number, number, number, number]>()
  let [x, y, tall] = [4, 4, 0]
  for (const [key, w, h] of SIGN_SIZES) {
    if (x + w > SIGN_ATLAS.width - 2) [x, y, tall] = [4, y + tall + 6, 0]
    out.set(key, [x, y, w, h])
    ;[x, tall] = [x + w + 6, Math.max(tall, h)]
  }
  return out
})()

export const UP: P3 = [0, 1, 0]
export const DOWN: P3 = [0, -1, 0]
export const minus = (v: P3): P3 => [-v[0], -v[1], -v[2]]

/** A ground point at a height. */
export const lift = (p: P2, y: number): P3 => [p[0], y, p[1]]

/** The kit plus what only this ground needs: boards, glass and wire fences. */
export function colosoKit(info: Pick<StadiumInfo, 'pitch' | 'x' | 'z'>) {
  const kit = makeKit(info)
  const [signs, glass, chain, bars] = [new Builder(), new Builder(), new Builder(), new Builder()]
  /** One entry of the sign atlas on any quad: bottom left, bottom right, top right, top left as read. */
  const decal = (key: string, a: P3, b: P3, c: P3, d: P3, out: P3): void => {
    const [x, y, w, h] = SIGNS.get(key)!
    const uv: UV = [(x + 1) / SIGN_ATLAS.width, 1 - (y + h - 1) / SIGN_ATLAS.height, (x + w - 1) / SIGN_ATLAS.width, 1 - (y + 1) / SIGN_ATLAS.height]
    kit.quad(signs, a, b, c, d, out, '#ffffff', uv)
  }
  /** A board between two ground points, left and right as seen by its reader. */
  const board = (key: string, left: P2, right: P2, y0: number, y1: number, out: P2): void =>
    decal(key, lift(left, y0), lift(right, y0), lift(right, y1), lift(left, y1), lift(out, 0))
  const pane = (a: P2, b: P2, y0: number, y1: number, out: P2, collide = false): void =>
    kit.quad(glass, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [out[0], 0, out[1]], PAINT.glass, undefined, collide)
  /** Wire between two points: seen from both sides, solid up to its top. */
  const wire = (to: Builder, a: P3, b: P3, height: number, collide = true): void => {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2])
    kit.quad(to, a, b, [b[0], b[1] + height, b[2]], [a[0], a[1] + height, a[2]], [b[2] - a[2], 0, a[0] - b[0]], '#ffffff', [0, 0, l, height], collide)
  }
  /** Vertical cylinder, or an arc of it, facing outwards (or inwards). */
  const drum = (to: Builder, c: P2, r: number, y0: number, y1: number, color: string, collide = false, inwards = false, sides = 24): void => {
    for (let k = 0; k < sides; k++) {
      const [s, t] = [(k / sides) * Math.PI * 2, ((k + 1) / sides) * Math.PI * 2]
      const p = (a: number, y: number): P3 => [c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r]
      const m = (s + t) / 2
      const sign = inwards ? -1 : 1
      kit.quad(to, p(s, y0), p(t, y0), p(t, y1), p(s, y1), [Math.cos(m) * sign, 0, Math.sin(m) * sign], color, undefined, collide)
    }
  }
  /** Flat ring or disc. */
  const disc = (c: P2, r0: number, r1: number, y: number, up: boolean, color: string, sides = 24): void => {
    for (let k = 0; k < sides; k++) {
      const [s, t] = [(k / sides) * Math.PI * 2, ((k + 1) / sides) * Math.PI * 2]
      const p = (a: number, r: number): P3 => [c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r]
      kit.quad(kit.frame, p(s, r0), p(s, r1), p(t, r1), p(t, r0 + 1e-4), up ? UP : DOWN, color)
    }
  }
  const slab = (ring: readonly [P2, P2, P2, P2], y: number, up: boolean, color: string, collide = false): void => {
    const [a, b, c, d] = ring.map((p): P3 => [p[0], y, p[1]]) as [P3, P3, P3, P3]
    kit.quad(kit.frame, a, b, c, d, up ? UP : DOWN, color, undefined, collide)
  }
  return { ...kit, signs, glass, chain, bars, decal, board, pane, wire, drum, disc, slab }
}
export type ColosoKit = ReturnType<typeof colosoKit>
