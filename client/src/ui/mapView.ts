import type { WorldIndex } from '../game/realWorld/types'

export interface MapView {
  readonly cx: number
  readonly cz: number
  /** Pixels per metre. */
  readonly scale: number
}

/** Fit all playable chunks, including the river, without stretching either axis. */
export function cityView(index: WorldIndex, width: number, height: number): MapView {
  const size = index.chunkSize
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const { cx, cz } of index.chunks) {
    x0 = Math.min(x0, cx * size)
    x1 = Math.max(x1, (cx + 1) * size)
    z0 = Math.min(z0, cz * size)
    z1 = Math.max(z1, (cz + 1) * size)
  }
  if (!index.chunks.length) return { cx: 0, cz: 0, scale: 1 }
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, scale: Math.min(width / (x1 - x0), height / (z1 - z0)) * 0.93 }
}

/** Pixel offsets from the viewport centre. Positive z points down, like canvas y. */
export function mapOffset(view: MapView, x: number, z: number) {
  return { x: (x - view.cx) * view.scale, y: (z - view.cz) * view.scale }
}

export function panView(view: MapView, dx: number, dy: number): MapView {
  return { cx: view.cx - dx / view.scale, cz: view.cz - dy / view.scale, scale: view.scale }
}

/** Keep the world point under the pointer stationary while zooming. */
export function zoomView(view: MapView, fit: MapView, factor: number, dx = 0, dy = 0): MapView {
  const scale = Math.max(fit.scale, Math.min(fit.scale * 32, view.scale * factor))
  if (scale === fit.scale) return fit
  const shift = 1 / view.scale - 1 / scale
  return { cx: view.cx + dx * shift, cz: view.cz + dy * shift, scale }
}
