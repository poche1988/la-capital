import type { Club } from './barrios'

type Ctx = CanvasRenderingContext2D
const INK = '#eceae4'
/** The clubs of the game are fictional: a plain shield in their colours with invented initials, never the real crests. */
const CREST = {
  fiebre: { initials: 'NOB', a: '#c4161c', b: '#1b1b1d' },
  guerreros: { initials: 'CAR', a: '#1c3f9f', b: '#f0bd1a' },
} as const

function outline(g: Ctx, x: number, y: number, w: number, h: number): void {
  g.beginPath()
  g.moveTo(x, y + h * 0.12)
  g.quadraticCurveTo(x + w * 0.3, y + h * 0.13, x + w * 0.5, y)
  g.quadraticCurveTo(x + w * 0.7, y + h * 0.13, x + w, y + h * 0.12)
  g.bezierCurveTo(x + w * 1.02, y + h * 0.55, x + w * 0.9, y + h * 0.82, x + w * 0.5, y + h)
  g.bezierCurveTo(x + w * 0.1, y + h * 0.82, x - w * 0.02, y + h * 0.55, x, y + h * 0.12)
  g.closePath()
}

/** Halved in red and black, or in blue and yellow stripes; white outline. `ring` draws the outline and the initials only. */
export function shield(g: Ctx, x: number, y: number, w: number, h: number, ring = false, club: Club = 'fiebre'): void {
  const { initials, a, b } = CREST[club]
  if (!ring) {
    g.save()
    outline(g, x, y, w, h)
    g.clip()
    const bands = club === 'fiebre' ? 2 : 7
    for (let i = 0; i < bands; i++) {
      g.fillStyle = i % 2 ? b : a
      g.fillRect(x - 1 + (i * (w + 2)) / bands, y, (w + 2) / bands + 1, h)
    }
    if (club === 'guerreros') {
      // The letters need a plain ground to be read on.
      g.fillStyle = a
      g.fillRect(x, y + h * 0.26, w, h * 0.34)
    }
    g.restore()
  }
  outline(g, x, y, w, h)
  g.strokeStyle = INK
  g.lineWidth = w * (ring ? 0.045 : 0.06)
  g.stroke()
  g.save()
  g.font = '900 100px "Arial Black", Impact, sans-serif'
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = INK
  const m = g.measureText(initials)
  g.translate(x + w * 0.17, y + h * 0.55)
  g.scale((w * 0.66) / m.width, (h * 0.24) / (m.actualBoundingBoxAscent || 72))
  g.fillText(initials, 0, 0)
  g.restore()
}
