import type { Rect } from './types'

export interface LayoutConfig {
  readonly cols: number
  readonly rows: number
  readonly blockSize: number
  readonly streetWidth: number
  readonly boulevardWidth: number
  /** Index of the vertical street (0..cols) that is the boulevard. */
  readonly boulevardStreet: number
  readonly plaza: { readonly col: number; readonly row: number }
}

export const DEFAULT_LAYOUT: LayoutConfig = {
  cols: 4,
  rows: 3,
  blockSize: 70,
  streetWidth: 14,
  boulevardWidth: 34,
  boulevardStreet: 2,
  plaza: { col: 1, row: 1 },
}

export interface Street {
  readonly id: string
  /** 'z' = runs north-south at x = center; 'x' = runs east-west at z = center. */
  readonly axis: 'x' | 'z'
  readonly center: number
  readonly width: number
  readonly boulevard: boolean
}

export interface Block {
  readonly id: string
  readonly col: number
  readonly row: number
  readonly rect: Rect
  readonly kind: 'built' | 'plaza'
  readonly nextToBoulevard: boolean
}

export interface Layout {
  readonly config: LayoutConfig
  readonly streets: readonly Street[]
  readonly blocks: readonly Block[]
  readonly bounds: Rect
  readonly boulevard: Street
}

interface Span {
  readonly streets: readonly { center: number; width: number }[]
  readonly blocks: readonly { start: number; end: number }[]
  readonly total: number
}

/** Alternating street/block strip, centred on the origin. */
function buildSpan(count: number, blockSize: number, widthOf: (streetIndex: number) => number): Span {
  const streets: { center: number; width: number }[] = []
  const blocks: { start: number; end: number }[] = []
  let pos = 0
  for (let i = 0; i <= count; i++) {
    const width = widthOf(i)
    streets.push({ center: pos + width / 2, width })
    pos += width
    if (i < count) {
      blocks.push({ start: pos, end: pos + blockSize })
      pos += blockSize
    }
  }
  const half = pos / 2
  return {
    streets: streets.map((s) => ({ ...s, center: s.center - half })),
    blocks: blocks.map((b) => ({ start: b.start - half, end: b.end - half })),
    total: pos,
  }
}

export function generateLayout(config: LayoutConfig = DEFAULT_LAYOUT): Layout {
  const xSpan = buildSpan(config.cols, config.blockSize, (i) =>
    i === config.boulevardStreet ? config.boulevardWidth : config.streetWidth,
  )
  const zSpan = buildSpan(config.rows, config.blockSize, () => config.streetWidth)

  const streets: Street[] = [
    ...xSpan.streets.map((s, i) => ({
      id: `v${i}`,
      axis: 'z' as const,
      center: s.center,
      width: s.width,
      boulevard: i === config.boulevardStreet,
    })),
    ...zSpan.streets.map((s, i) => ({
      id: `h${i}`,
      axis: 'x' as const,
      center: s.center,
      width: s.width,
      boulevard: false,
    })),
  ]

  const blocks: Block[] = []
  zSpan.blocks.forEach((zb, row) => {
    xSpan.blocks.forEach((xb, col) => {
      const isPlaza = col === config.plaza.col && row === config.plaza.row
      blocks.push({
        id: `b${col}-${row}`,
        col,
        row,
        rect: { x0: xb.start, x1: xb.end, z0: zb.start, z1: zb.end },
        kind: isPlaza ? 'plaza' : 'built',
        nextToBoulevard: col === config.boulevardStreet - 1 || col === config.boulevardStreet,
      })
    })
  })

  const boulevard = streets.find((s) => s.boulevard)
  if (!boulevard) throw new Error('Layout config has no boulevard street.')

  return {
    config,
    streets,
    blocks,
    boulevard,
    bounds: { x0: -xSpan.total / 2, x1: xSpan.total / 2, z0: -zSpan.total / 2, z1: zSpan.total / 2 },
  }
}
