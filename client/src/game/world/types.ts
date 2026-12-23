export type Vec3 = readonly [number, number, number]

/** Axis-aligned rectangle on the ground plane (x east, z south). */
export interface Rect {
  readonly x0: number
  readonly x1: number
  readonly z0: number
  readonly z1: number
}

export type Facing = 'n' | 's' | 'e' | 'w'

/** A renderable axis-aligned box; also used as the source of colliders. */
export interface Box {
  readonly position: Vec3
  readonly scale: Vec3
  readonly color: string
  /** Optional Euler rotation in radians, order YXZ: [pitch, yaw, roll]. */
  readonly rot?: Vec3
}

/** Box covering a ground rect between heights y0 and y1. */
export function slab(rect: Rect, y0: number, y1: number, color: string): Box {
  return {
    position: [(rect.x0 + rect.x1) / 2, (y0 + y1) / 2, (rect.z0 + rect.z1) / 2],
    scale: [rect.x1 - rect.x0, y1 - y0, rect.z1 - rect.z0],
    color,
  }
}

/** Box from a center point on the ground, width/depth and heights. */
export function column(cx: number, cz: number, w: number, d: number, y0: number, y1: number, color: string): Box {
  return slab({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 }, y0, y1, color)
}

/** A thin box stretched between two points, used for wires and cables. */
export function segment(a: Vec3, b: Vec3, thickness: number, color: string): Box {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const flat = Math.hypot(dx, dz)
  return {
    position: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    scale: [thickness, thickness, Math.hypot(flat, dy)],
    color,
    rot: [-Math.atan2(dy, flat), Math.atan2(dx, dz), 0],
  }
}
