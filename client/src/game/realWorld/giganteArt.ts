import { CanvasTexture, SRGBColorSpace, type Texture } from 'three'
import { createRng } from '../world/rng'
import { ATLAS, BANNER, isAisle, PAINT, planOf, seatColors, stripKey, STANDS, STRIPS, THIRD, type Lettering, type Stand, type Tier } from './gigante'

const FONT = '"Arial Black", "Archivo Black", Impact, "Helvetica Neue", Arial, sans-serif'

export function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return [c, c.getContext('2d', { willReadFrequently: true })!]
}

/** Stretches a line of text to fill a box, as sign painters do. */
export function fillText(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, color: string, weight = 900): void {
  g.save()
  g.font = `${weight} 100px ${FONT}`
  g.textBaseline = 'alphabetic'
  g.fillStyle = color
  const m = g.measureText(text)
  const tall = m.actualBoundingBoxAscent || 72
  g.translate(x, y + h)
  g.scale(w / m.width, h / tall)
  g.fillText(text, 0, 0)
  g.restore()
}

/** Letters sampled at one point per seat, from a larger drawing so the strokes stay even. */
const letters: Lettering = (text, across, up) => {
  const k = 8
  const [c, g] = canvas(across * k, up * k)
  // Letter by letter with a clear seat in between: a proportional line of text closes up at this resolution.
  const chars = [...text]
  const wide = (ch: string): number => (ch === ' ' ? 0.55 : ch === 'I' || ch === '1' ? 0.5 : 1)
  const unit = c.width / chars.reduce((n, ch) => n + wide(ch), 0)
  let x = 0
  for (const ch of chars) {
    if (ch !== ' ') fillText(g, ch, x + unit * 0.06, 0, unit * (wide(ch) - 0.2), c.height, '#fff')
    x += unit * wide(ch)
  }
  const data = g.getImageData(0, 0, c.width, c.height).data
  return Array.from({ length: across * up }, (_, i) => {
    let ink = 0
    for (let a = 1; a < k; a += 2) for (let b = 1; b < k; b += 2) ink += data[((Math.floor(i / across) * k + b) * c.width + (i % across) * k + a) * 4 + 3]! > 127 ? 1 : 0
    return ink >= 8
  })
}

const grids = new Map<Tier, (string | null)[][]>()
export function tierColors(stand: Stand, tier: Tier): (string | null)[][] {
  let grid = grids.get(tier)
  if (!grid) grids.set(tier, (grid = seatColors(stand, tier, letters)))
  return grid
}

export const shade = (hex: string, k: number): string => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('')

function paintTier(g: CanvasRenderingContext2D, stand: Stand, tier: Tier, rng: () => number): void {
  const strip = STRIPS.get(stripKey(stand, tier.name))!
  const plan = planOf(stand)
  const { width: W, row: H } = ATLAS
  const seats = tier.kind === 'seats'
  const grid = seats ? tierColors(stand, tier) : null
  const bare = stand === THIRD ? '#c4c6c4' : seats ? '#7d8694' : tier.color
  for (let r = 0; r < tier.rows; r++) {
    const y = strip.y + strip.h - (r + 1) * H
    // Tread above, riser below (see buildGigante).
    g.fillStyle = shade(bare, 0.96 + rng() * 0.08)
    g.fillRect(0, y, W, H)
    g.fillStyle = shade(bare, seats ? 0.62 : 0.72)
    g.fillRect(0, y + H * 0.55, W, H * 0.45)
    if (grid) {
      const n = grid[r]!.length
      const step = W / n
      grid[r]!.forEach((color, c) => {
        const x = c * step
        if (!color) {
          g.fillStyle = shade(stand === THIRD ? '#dadcd9' : '#98a0aa', c % 2 ? 1 : 0.95)
          g.fillRect(x, y, step + 0.5, H * 0.55)
          return
        }
        // Pan and backrest: sun-faded differently seat by seat.
        const fade = 0.92 + rng() * 0.16
        g.fillStyle = shade(color, fade)
        g.fillRect(x + step * 0.07, y, step * 0.86, H * 0.42)
        g.fillStyle = shade(color, fade * 0.94)
        g.fillRect(x + step * 0.07, y + H * 0.56, step * 0.86, H * 0.32)
      })
    } else {
      // Worn paint on the terraces, and the yellow line some rows keep.
      for (let k = 0; k < 90; k++) {
        g.fillStyle = rng() < 0.6 ? 'rgba(210,225,235,0.13)' : 'rgba(15,40,80,0.13)'
        g.fillRect(rng() * W, y + rng() * H * 0.5, 6 + rng() * 60, 1 + rng() * 3)
      }
      const n = Math.round(plan.length)
      for (let c = 0; c < n; c++)
        if (isAisle(plan, tier, (c + 0.5) / n)) {
          g.fillStyle = r % 2 ? '#8fb2cf' : '#a5c1d8'
          g.fillRect((c / n) * W, y, W / n + 0.5, H * 0.55)
        }
    }
  }
}

let atlas: CanvasTexture | null = null
/** All the seating of the ground, its crowns, pitch-side walls and the banner, in one texture. */
export function giganteAtlas(): CanvasTexture {
  if (atlas) return atlas
  const [c, g] = canvas(ATLAS.width, ATLAS.height)
  const rng = createRng(1926)
  const W = ATLAS.width
  g.fillStyle = PAINT.blue
  g.fillRect(0, 0, W, ATLAS.height)
  for (const stand of [...STANDS, THIRD]) {
    for (const tier of stand.tiers) paintTier(g, stand, tier, rng)
    const crown = STRIPS.get(stripKey(stand, 'crown'))
    if (crown && stand.crown) {
      g.fillStyle = PAINT.cream
      g.fillRect(0, crown.y - 3, W, crown.h + 6)
      // Cut-out letters set word by word, spread along the wall.
      const words = stand.crown.text.split(' ')
      const [x0, x1] = [stand.crown.u[0] * W, stand.crown.u[1] * W]
      const unit = (x1 - x0) / (stand.crown.text.length + (words.length - 1) * 2)
      let x = x0
      for (const word of words) {
        ;[...word].forEach((ch, i) => fillText(g, ch, x + i * unit + unit * (ch === 'I' ? 0.32 : 0.08), crown.y + 5, unit * (ch === 'I' ? 0.3 : 0.8), crown.h - 12, PAINT.deep))
        x += (word.length + 3) * unit
      }
    }
    const wall = STRIPS.get(stripKey(stand, 'wall'))
    if (wall) {
      const popular = stand.side === 'regatas' || stand.side === 'genova'
      const text = popular ? 'LA CAPITAL' : 'GIGANTE DE ARROYITO'
      const n = popular ? 8 : 9
      for (let k = 0; k < n; k++) {
        const [x, w] = [(k * W) / n, W / n]
        g.fillStyle = k % 2 ? PAINT.yellow : PAINT.deep
        g.fillRect(x, wall.y - 3, w + 1, wall.h + 6)
        fillText(g, text, x + w * 0.12, wall.y + 5, w * 0.76, wall.h - 10, k % 2 ? PAINT.deep : PAINT.yellow)
      }
    }
  }
  const banner = STRIPS.get('banner')!
  g.fillStyle = PAINT.deep
  g.fillRect(0, banner.y - 3, W, banner.h + 6)
  fillText(g, BANNER, W * 0.03, banner.y + 6, W * 0.94, banner.h - 12, PAINT.yellow)
  atlas = finish(new CanvasTexture(c))
  return atlas
}

export function finish<T extends Texture>(t: T): T {
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 16
  return t
}

const once = new Map<string, CanvasTexture>()
export function drawn(key: string, width: number, height: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  let t = once.get(key)
  if (!t) {
    const [c, g] = canvas(width, height)
    draw(g, width, height)
    once.set(key, (t = finish(new CanvasTexture(c))))
  }
  return t
}

export const screenTexture = (): CanvasTexture =>
  drawn('screen', 1024, 500, (g, w, h) => {
    g.fillStyle = PAINT.deep
    g.fillRect(0, 0, w, h)
    fillText(g, 'ESTADIO MUNDIALISTA', w * 0.16, 20, w * 0.68, 28, '#ffffff')
    fillText(g, 'GIGANTE DE ARROYITO', w * 0.16, 58, w * 0.68, 34, PAINT.yellow)
    g.fillStyle = '#070b12'
    g.fillRect(24, 112, w - 48, h - 136)
    const glow = g.createLinearGradient(0, 112, 0, h)
    glow.addColorStop(0, '#0d2a63')
    glow.addColorStop(1, '#050b1c')
    g.fillStyle = glow
    g.fillRect(34, 122, w - 68, h - 156)
    fillText(g, '100 AÑOS', w * 0.27, 168, w * 0.46, 110, PAINT.yellow)
    fillText(g, '1926 · 2026', w * 0.33, 316, w * 0.34, 44, '#ffffff')
    fillText(g, 'ARROYITO · ROSARIO', w * 0.33, 390, w * 0.34, 26, '#8db4ea')
    // LED mesh.
    g.fillStyle = 'rgba(0,0,0,0.16)'
    for (let y = 122; y < h - 34; y += 4) g.fillRect(34, y, w - 68, 1.4)
  })

/** Names over the gate arch: two boards, as on the river entrance. */
export const gateTexture = (board: 'club' | 'ground'): CanvasTexture =>
  drawn('gate-' + board, 1024, board === 'club' ? 160 : 180, (g, w, h) => {
    g.fillStyle = '#152a66'
    g.fillRect(0, 0, w, h)
    if (board === 'club') fillText(g, 'LOS GUERREROS', w * 0.14, h * 0.27, w * 0.72, h * 0.46, PAINT.yellow)
    else {
      fillText(g, 'ESTADIO MUNDIALISTA', w * 0.26, h * 0.17, w * 0.48, h * 0.26, '#ffffff')
      fillText(g, 'GIGANTE DE ARROYITO', w * 0.26, h * 0.55, w * 0.48, h * 0.28, PAINT.yellow)
      g.fillStyle = PAINT.yellow
      for (let k = 0; k < 4; k++) for (const x of [0.05, 0.78]) g.fillRect(w * x, h * (0.24 + k * 0.16), w * 0.17, 5)
    }
  })

export const tunnelTexture = (): CanvasTexture =>
  drawn('tunnel', 512, 170, (g, w, h) => {
    g.fillStyle = PAINT.deep
    g.fillRect(0, 0, w, h)
    fillText(g, 'GIGANTE', w * 0.12, h * 0.24, w * 0.76, h * 0.52, '#f4f6f8')
  })

export const netTexture = (): CanvasTexture =>
  drawn('net', 256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.strokeStyle = 'rgba(245,248,250,0.95)'
    g.lineWidth = 1.6
    g.beginPath()
    for (let x = 0; x <= w; x += 8) {
      g.moveTo(x, 0)
      g.lineTo(x, h)
    }
    for (let y = 0; y <= h; y += 8) {
      g.moveTo(0, y)
      g.lineTo(w, y)
    }
    g.stroke()
  })
