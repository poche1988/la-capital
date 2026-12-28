import data from './bridges.json'
import { nearRamp } from '../world/spots'
import type { ChunkRoad } from './types'

/**
 * Bridges, ramps and banks of the Circunvalación (docs/RELIEF.md), worked out by tools/worldgen/bridges.py. Heights are
 * metres over the ground of the place; the geometry itself is streamed by Bridges.tsx.
 */
interface Piece {
  readonly p: readonly number[]
  /** Height of each point; absent where the road is on the ground. */
  readonly h?: readonly number[]
}
const roads = new Map(Object.entries(data.roads as Record<string, readonly Piece[]>))
const shapes = new Map(Object.entries(data.shape as Record<string, { w: number; one?: 1 }>))
export const BRIDGE_SECTORS: ReadonlySet<string> = new Set(data.sectors)

/** The road as stretches on the ground and stretches in the air. */
export function raise(road: ChunkRoad): readonly ChunkRoad[] {
  const shape = shapes.get(road.id)
  const own = shape ? { ...road, width: shape.w, ...(shape.one ? { oneWay: true, forward: true } : {}) } : road
  const pieces = roads.get(road.id)
  if (!pieces) return shape ? [own] : [road]
  return pieces.map(({ p, h }, k) => ({ ...own, id: `${road.id}^${k}`, points: p, ...(h ? { heights: h } : {}) }))
}

const CELLS = 50
const cover = new Map(Object.entries(data.cover as Record<string, string>).map(([k, hex]) => [k, Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16))]))
/** Whether a bank, a ramp or a deck is over (x, z): nothing made for flat ground may stand there. */
export function underBridge(x: number, z: number): boolean {
  const [cx, cz] = [Math.floor(x / 250), Math.floor(z / 250)]
  const bits = cover.get(`${cx}_${cz}`)
  if (!bits) return false
  const k = Math.floor((z - cz * 250) / 5) * CELLS + Math.floor((x - cx * 250) / 5)
  return (bits[k >> 3]! & (1 << (k & 7))) !== 0
}

type Probe = (x: number, z: number, from: number) => number | null
let probe: Probe | null = null
/** Bridges.tsx answers with the surface under a point, once its colliders are in the world. */
export function setFloorProbe(p: Probe | null): void {
  probe = p
}
/** How much higher than something's feet a surface may be and still be what it stands on. */
const REACH = 1.1
/** Height of the bank, ramp or deck that something at height `y` is on; 0 on the ground. */
export const floorAt = (x: number, z: number, y = 0): number => (probe && (underBridge(x, z) || nearRamp(x, z)) ? Math.max(0, probe(x, z, y + REACH) ?? 0) : 0)

/** Colliders one drives and walks on. Cars follow them with `floorAt` instead of bumping into every joint. */
export const floorHandles = new Set<number>()

export const PARTS = ['asphalt', 'paint', 'concrete', 'metal', 'lamp', 'floor', 'earth', 'wall'] as const
export type Part = (typeof PARTS)[number]
export interface Shape {
  /** World metres, at the height it is drawn. */
  readonly positions: Float32Array
  readonly colors: Uint8Array
  readonly index: Uint16Array | Uint32Array
}

export function parseBridges(buffer: ArrayBuffer, cx: number, cz: number): Record<Part, Shape> {
  const view = new DataView(buffer)
  if (view.getUint32(0) !== 0x42524731) throw new Error('Not a bridge file')
  let at = 4
  const pad = (): void => void (at += -at & 3)
  const [ox, oz] = [cx * 250 + 125, cz * 250 + 125]
  const out = {} as Record<Part, Shape>
  for (const part of PARTS) {
    const [n, m] = [view.getUint32(at, true), view.getUint32(at + 4, true)]
    at += 8
    const q = new Int16Array(buffer, at, n * 3)
    at += n * 6
    pad()
    const colors = new Uint8Array(buffer, at, n * 3).slice()
    at += n * 3
    pad()
    const index = n > 65535 ? new Uint32Array(buffer, at, m * 3).slice() : new Uint16Array(buffer, at, m * 3).slice()
    at += index.byteLength
    pad()
    const positions = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i += 3) {
      positions[i] = q[i]! / 100 + ox
      positions[i + 1] = q[i + 1]! / 100
      positions[i + 2] = q[i + 2]! / 100 + oz
    }
    out[part] = { positions, colors, index }
  }
  return out
}
