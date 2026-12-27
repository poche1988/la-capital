import { CanvasTexture, RepeatWrapping } from 'three'
import { createRng } from '../world/rng'
import { ATLAS, BANNER, PALOMAR_1974, RINGS, seatColors, STRIPS, UPPERS, lengthOf, tallest, type Ring, type Upper } from './coloso'
import { DOORS, PAINT, SIGN_ATLAS, SIGNS } from './colosoKit'
import { canvas, drawn, fillText, finish, shade } from './giganteArt'

type Ctx = CanvasRenderingContext2D
const INK = '#eceae4'
/** The game's club is fictional: a plain halved shield with invented initials, never the real crest. */
const INITIALS = 'NOB'

function shieldPath(g: Ctx, x: number, y: number, w: number, h: number): void {
  g.beginPath()
  g.moveTo(x, y + h * 0.12)
  g.quadraticCurveTo(x + w * 0.3, y + h * 0.13, x + w * 0.5, y)
  g.quadraticCurveTo(x + w * 0.7, y + h * 0.13, x + w, y + h * 0.12)
  g.bezierCurveTo(x + w * 1.02, y + h * 0.55, x + w * 0.9, y + h * 0.82, x + w * 0.5, y + h)
  g.bezierCurveTo(x + w * 0.1, y + h * 0.82, x - w * 0.02, y + h * 0.55, x, y + h * 0.12)
  g.closePath()
}
/** Red left, black right, white outline. `ring` draws the outline and the initials only. */
function shield(g: Ctx, x: number, y: number, w: number, h: number, ring = false): void {
  if (!ring) {
    g.save()
    shieldPath(g, x, y, w, h)
    g.clip()
    g.fillStyle = PAINT.red
    g.fillRect(x, y, w / 2, h)
    g.fillStyle = PAINT.black
    g.fillRect(x + w / 2, y, w / 2 + 1, h)
    g.restore()
  }
  shieldPath(g, x, y, w, h)
  g.strokeStyle = INK
  g.lineWidth = w * (ring ? 0.045 : 0.06)
  g.stroke()
  fillText(g, INITIALS, x + w * 0.17, y + h * 0.31, w * 0.66, h * 0.24, INK)
}

/** Weathering shared by painted concrete: scuffs, and dirt along the foot of each step. */
function wear(g: Ctx, y: number, rows: number, rng: () => number): void {
  const { width: W, row: H } = ATLAS
  for (let r = 0; r < rows; r++) {
    const top = y + r * H
    g.fillStyle = `rgba(0,0,0,${0.02 + rng() * 0.05})`
    g.fillRect(0, top, W, H)
    // Riser in the shade of the step.
    g.fillStyle = 'rgba(0,0,0,0.3)'
    g.fillRect(0, top + H * 0.55, W, H * 0.45)
    g.fillStyle = 'rgba(255,255,255,0.07)'
    g.fillRect(0, top + H * 0.48, W, 1)
    for (let k = 0; k < 46; k++) {
      g.fillStyle = rng() < 0.6 ? 'rgba(235,225,220,0.09)' : 'rgba(0,0,0,0.12)'
      g.fillRect(rng() * W, top + rng() * H * 0.5, 5 + rng() * 60, 1 + rng() * 2)
    }
  }
}

function paintRing(g: Ctx, ring: Ring, rng: () => number): void {
  const strip = STRIPS.get(ring.key)!
  const { width: W, row: H } = ATLAS
  const count = ring.rows[1] - ring.rows[0]
  const y = (r: number): number => strip.y + strip.h - (r + 1) * H
  for (let r = 0; r < count; r++) {
    g.fillStyle = ring.seats ? '#4a4b4d' : r + ring.rows[0] >= ring.redFrom ? PAINT.red : '#2c2d31'
    g.fillRect(0, y(r) - (r === count - 1 ? 3 : 0), W, H + 3)
  }
  if (ring.key === 'norte' && PALOMAR_1974) [...'1974'].forEach((ch, i) => fillText(g, ch, W * (0.27 + i * 0.125), y(18), W * 0.055, H * 16, INK))
  wear(g, strip.y, count, rng)
  if (ring.seats) {
    seatColors(ring).forEach((row, r) => {
      const step = W / row.length
      row.forEach((color, c) => {
        if (!color) return
        const fade = 0.9 + rng() * 0.2
        g.fillStyle = shade(color, fade)
        g.fillRect(c * step + step * 0.08, y(r), step * 0.84, H * 0.42)
        g.fillStyle = shade(color, fade * 0.85)
        g.fillRect(c * step + step * 0.08, y(r) + H * 0.56, step * 0.84, H * 0.34)
      })
    })
    return
  }
  const boards = STRIPS.get(ring.key + '/boards')!
  g.fillStyle = PAINT.soot
  g.fillRect(0, boards.y - 3, W, boards.h + 6)
  // Two rounds of the same phrases keep the letters in proportion around the long bends.
  const all = ring.key === 'norte' ? [...ring.boards, ...ring.boards] : ring.boards
  all.forEach((text, i) => {
    const [x, w] = [(i * W) / all.length, W / all.length]
    if (ring.key === 'norte' && i % 2) {
      g.fillStyle = PAINT.red
      g.fillRect(x, boards.y - 3, w, boards.h + 6)
    }
    fillText(g, text, x + w * 0.06, boards.y + 8, w * 0.88, boards.h - 16, INK)
  })
}

function paintUpper(g: Ctx, tier: Upper, rng: () => number): void {
  const strip = STRIPS.get(tier.key)!
  const { width: W, row: H } = ATLAS
  const rows = tallest(tier)
  const x = (a: number): number => (a / lengthOf(tier)) * W
  const y = (r: number): number => strip.y + strip.h - r * H
  g.fillStyle = PAINT.red
  g.fillRect(0, strip.y - 3, x(tier.split), strip.h + 6)
  g.fillStyle = '#2a2b30'
  g.fillRect(x(tier.split), strip.y - 3, W - x(tier.split), strip.h + 6)
  for (const l of tier.letters) fillText(g, l.text, x(l.a[0]), y(l.rows[1]), x(l.a[1]) - x(l.a[0]), (l.rows[1] - l.rows[0]) * H, INK)
  if (tier.key === 'maxi') {
    // Outlined shield across the colour split, squeezed by the slope: rows are taller than they look from the pitch.
    const w = x(17.5)
    g.globalAlpha = 0.86
    shield(g, x(tier.split) - w / 2, y(31), w, 28 * H, true)
    g.globalAlpha = 1
  }
  wear(g, strip.y, rows, rng)
  // Joints between the precast steps.
  g.fillStyle = 'rgba(0,0,0,0.35)'
  for (let k = 1; k < tier.frames - 1; k++) g.fillRect(x((lengthOf(tier) * k) / (tier.frames - 1)), strip.y, 1, strip.h)
  const crown = STRIPS.get(tier.key + '/crown')!
  g.fillStyle = PAINT.black
  g.fillRect(0, crown.y - 3, W, crown.h + 6)
  const chars = [...tier.crown]
  const unit = (W * 0.9) / chars.length
  chars.forEach((ch, i) => {
    if (ch === ' ') return
    const thin = ch === 'I' || ch === '.'
    fillText(g, ch, W * 0.05 + unit * (i + (thin ? 0.38 : 0.18)), crown.y + (ch === '.' ? crown.h - 13 : 6), unit * (ch === '.' ? 0.12 : thin ? 0.24 : 0.64), ch === '.' ? 6 : crown.h - 13, INK)
  })
}

let atlas: CanvasTexture | null = null
/** All the terraces of the ground with their colours, numbers, crowns and boards, in one texture. */
export function colosoAtlas(): CanvasTexture {
  if (atlas) return atlas
  const [c, g] = canvas(ATLAS.width, ATLAS.height)
  const rng = createRng(1911)
  const W = ATLAS.width
  g.fillStyle = PAINT.black
  g.fillRect(0, 0, W, ATLAS.height)
  for (const r of RINGS) paintRing(g, r, rng)
  for (const t of UPPERS) paintUpper(g, t, rng)
  const banner = STRIPS.get('banner')!
  BANNER.forEach((text, i) => {
    g.fillStyle = i ? PAINT.black : PAINT.bright
    g.fillRect(i ? W * 0.53 : 0, banner.y - 3, W * (i ? 0.47 : 0.53), banner.h + 6)
    fillText(g, text, W * (i ? 0.555 : 0.1), banner.y + 7, W * (i ? 0.36 : 0.4), banner.h - 14, INK)
  })
  const front = STRIPS.get('front')!
  g.fillStyle = PAINT.deep
  g.fillRect(0, front.y - 3, W, front.h + 6)
  fillText(g, 'EL MÁS GRANDE DEL INTERIOR', W * 0.22, front.y + 7, W * 0.56, front.h - 14, INK)
  atlas = finish(new CanvasTexture(c))
  return atlas
}

/** Everything written outside the bowl. */
export const signTextures = (): CanvasTexture =>
  drawn('coloso-signs', SIGN_ATLAS.width, SIGN_ATLAS.height, (g) => {
    const on = (key: string, back: string | null, draw: (x: number, y: number, w: number, h: number) => void): void => {
      const [x, y, w, h] = SIGNS.get(key)!
      if (back) {
        g.fillStyle = back
        g.fillRect(x - 2, y - 2, w + 4, h + 4)
      }
      draw(x, y, w, h)
    }
    const text = (key: string, back: string, words: string, ink: string = INK, side = 0.06): void => on(key, back, (x, y, w, h) => fillText(g, words, x + w * side, y + h * 0.24, w * (1 - 2 * side), h * 0.52, ink))
    const star = (x: number, y: number, r: number, color: string): void => {
      g.fillStyle = color
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5 - Math.PI / 2
        g.lineTo(x + Math.cos(a) * r * (k % 2 ? 0.42 : 1), y + Math.sin(a) * r * (k % 2 ? 0.42 : 1))
      }
      g.fill()
    }
    on('roof', PAINT.red, (x, y, w, h) => {
      const dark = '#2a090c'
      star(x + 50, y + h / 2, 20, dark)
      star(x + w - 50, y + h / 2, 20, dark)
      fillText(g, 'CLUB', x + 130, y + 12, 330, h - 24, dark)
      fillText(g, 'LA LEPRA', x + w - 700, y + 12, 570, h - 24, dark)
      shield(g, x + w / 2 - 98, y + 5, 40, h - 10)
    })
    on('fascia', PAINT.black, (x, y, w, h) => {
      for (const k of [0, 2, 4]) {
        g.fillStyle = PAINT.red
        g.fillRect(x + (w * k) / 5, y, w / 5, h)
      }
      ;['EL COLOSO', 'CLUB LA LEPRA', '', 'CLUB LA LEPRA', 'EL COLOSO'].forEach((t, i) => t && fillText(g, t, x + (w * (i + 0.16)) / 5, y + 9, (w / 5) * 0.68, h - 18, INK))
    })
    // The middle board leaves room for the shield that hangs in front of it.
    on('fascia', null, (x, y, w, h) => {
      fillText(g, 'ESTADIO', x + w * 0.416, y + 9, w * 0.052, h - 18, INK)
      fillText(g, 'EL COLOSO', x + w * 0.532, y + 9, w * 0.056, h - 18, INK)
    })
    on('strip', PAINT.black, (x, y, w, h) => {
      g.fillStyle = PAINT.bright
      g.fillRect(x, y, w * 0.2, h)
      g.fillRect(x + w * 0.8, y, w * 0.2, h)
      fillText(g, 'LA CAPITAL', x + w * 0.04, y + 11, w * 0.12, h - 22, INK)
      fillText(g, 'LA CAPITAL', x + w * 0.84, y + 11, w * 0.12, h - 22, INK)
      fillText(g, 'CLUB LA LEPRA', x + w * 0.25, y + 11, w * 0.2, h - 22, INK)
      fillText(g, 'ESTADIO EL COLOSO', x + w * 0.52, y + 11, w * 0.23, h - 22, INK)
    })
    on('gate', '#22242a', (x, y, w, h) => {
      const s = x + w * 0.36
      fillText(g, 'CLUB ATLÉTICO', s, y + 20, w * 0.44, 24, INK)
      fillText(g, 'LA LEPRA', s, y + 54, w * 0.56, 34, INK)
      fillText(g, 'ROSARIO EN EL MUNDO', s, y + 102, w * 0.5, 18, '#ea5a3c')
      fillText(g, 'BIENVENIDOS A LA CASA DEL CAMPEÓN', s, y + 138, w * 0.58, 12, INK, 600)
      for (let k = 0; k < 7; k++) star(s + 10 + k * 26, y + h - 26, 10, INK)
    })
    on('shield', null, (x, y, w, h) => {
      g.clearRect(x - 2, y - 2, w + 4, h + 4)
      shield(g, x + 8, y + 8, w - 16, h - 16)
    })
    on('micro', '#26282d', (x, y, w, h) => {
      const rng = createRng(1978)
      for (let k = 0; k < 500; k++) {
        g.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)'
        g.fillRect(x + rng() * (w - 40), y + rng() * (h - 14), 6 + rng() * 34, 2 + rng() * 12)
      }
      shield(g, x + w * 0.06, y + h * 0.1, w * 0.3, h * 0.78)
      fillText(g, 'LA', x + w * 0.44, y + h * 0.17, w * 0.2, h * 0.24, INK)
      fillText(g, 'LEPRA', x + w * 0.44, y + h * 0.52, w * 0.5, h * 0.28, INK)
    })
    on('bar', PAINT.black, (x, y, w, h) => {
      g.fillStyle = '#dfdcd2'
      g.font = '400 46px "Segoe Print", "Comic Sans MS", cursive'
      g.textBaseline = 'middle'
      g.fillText('LA VISERA  RESTO & BAR', x + 12, y + h / 2, w - 24)
    })
    text('shop', PAINT.red, 'TIENDA')
    text('tickets', PAINT.black, 'BOLETERÍA')
    text('members', PAINT.red, 'ATENCIÓN AL SOCIO', INK, 0.03)
    text('kiosk', PAINT.black, 'COBRO DE CUOTAS')
    text('populares', PAINT.red, 'POPULARES')
    text('shoulder', PAINT.black, 'MR11', INK, 0.12)
    for (const n of ['4', '3', '2', '1'])
      on('window' + n, PAINT.black, (x, y, w) => {
        g.fillStyle = PAINT.bright
        g.fillRect(x + 14, y + 6, w - 28, 68)
        fillText(g, n, x + 28, y + 14, w - 56, 52, INK)
        fillText(g, n === '1' ? 'COBRO DE CUOTAS' : 'ATENCIÓN AL SOCIO', x + 5, y + 84, w - 10, 11, INK, 700)
        // Slatted shutter.
        for (let k = 0; k < 9; k++) {
          g.fillStyle = k % 2 ? '#a8262f' : '#d8505a'
          g.fillRect(x + 8, y + 104 + k * 12, w - 16, 10)
        }
      })
    for (const [key, back, big] of [['bannerRed', PAINT.red, '11'], ['bannerBlack', PAINT.soot, '10']] as const)
      on(key, back, (x, y, w, h) => {
        g.fillStyle = back === PAINT.red ? PAINT.black : PAINT.red
        g.beginPath()
        g.moveTo(x, y + h)
        g.lineTo(x + w, y + h * 0.45)
        g.lineTo(x + w, y + h)
        g.fill()
        fillText(g, big, x + w * 0.16, y + h * 0.12, w * 0.68, h * 0.3, INK)
        shield(g, x + w * 0.3, y + h * 0.56, w * 0.4, h * 0.26)
        fillText(g, 'LA LEPRA', x + w * 0.12, y + h * 0.89, w * 0.76, h * 0.05, INK)
      })
    on('poster', PAINT.deep, (x, y, w, h) => {
      g.fillStyle = PAINT.black
      g.fillRect(x + w / 2, y, w / 2, h)
      fillText(g, 'LA CASA', x + w * 0.1, y + h * 0.18, w * 0.5, h * 0.2, INK)
      fillText(g, 'DE LA LEPRA', x + w * 0.1, y + h * 0.5, w * 0.56, h * 0.17, INK)
      shield(g, x + w * 0.73, y + h * 0.2, w * 0.19, h * 0.5)
    })
    for (const d of DOORS)
      on('door' + d, PAINT.black, (x, y, w, h) => {
        fillText(g, 'PUERTA', x + 8, y + 7, w - 16, 10, INK, 700)
        const narrow = d.length === 1
        fillText(g, d, x + w * (narrow ? 0.3 : 0.14), y + 25, w * (narrow ? 0.4 : 0.72), h - 33, INK)
      })
  })

/** One square metre of wire: chain link, or vertical bars with their rails. */
export const wireTexture = (kind: 'chain' | 'bars'): CanvasTexture => {
  const t = drawn('wire-' + kind, 256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    if (kind === 'chain') {
      g.strokeStyle = 'rgba(70,72,76,0.95)'
      g.lineWidth = 3
      const s = w / 8
      for (let k = -8; k <= 16; k++) for (const d of [1, -1]) {
        g.beginPath()
        g.moveTo(k * s, d > 0 ? 0 : h)
        g.lineTo(k * s + w, d > 0 ? h : 0)
        g.stroke()
      }
    } else {
      g.fillStyle = 'rgba(148,152,156,1)'
      for (let k = 0; k < 8; k++) g.fillRect((k + 0.5) * (w / 8) - 3, 0, 6, h)
      g.fillRect(0, h - 10, w, 9)
    }
  })
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

/** The lit shield on the visor. */
export const badgeTexture = (): CanvasTexture =>
  drawn('coloso-badge', 212, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    shield(g, 10, 10, w - 20, h - 20)
  })

export const colosoScreen = (): CanvasTexture =>
  drawn('coloso-screen', 512, 300, (g, w, h) => {
    const glow = g.createLinearGradient(0, 0, w, h)
    glow.addColorStop(0, '#7d0f1a')
    glow.addColorStop(0.5, '#1b0a0d')
    glow.addColorStop(1, '#07080a')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    shield(g, 40, 50, 150, 190)
    fillText(g, 'EL COLOSO', 225, 80, 250, 46, INK)
    fillText(g, 'LOCAL 0 · 0 VISITA', 225, 160, 250, 30, '#f3b8a8')
    fillText(g, 'LA CAPITAL', 225, 215, 160, 20, '#b9b5ae')
    g.fillStyle = 'rgba(0,0,0,0.18)'
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.4)
  })
