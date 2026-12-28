import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three'
import type { Club } from './barrios'
import { shield } from './crest'
import { drawFigure, HALF, type Figure } from './muralFigures'

/**
 * Painted walls. Football decides the colours of a neighbourhood, and what gets written there is mostly for the other side:
 * the taunts the supporters of Rosario really use, with their sources in docs/BARRIOS.md. Only invented crests and
 * no registered names of clubs (crest.ts, CLAUDE.md). Between them, the memorials and declarations of any wall in the city.
 */
export const COLS = 2
const [CELL_W, CELL_H] = [1024, 170]
/** Width over height of a design. */
export const MURAL_ASPECT = CELL_W / CELL_H

interface Design {
  readonly club: Club | null
  readonly text: string
  readonly look: 'bands' | 'lime' | 'spray'
  readonly figure?: Figure
  /** One at each end instead of only at the start. */
  readonly pair?: boolean
}
const OF_CLUB = 16
export const DESIGNS: readonly Design[] = [
  { club: 'fiebre', text: 'SIN ALIENTO', look: 'lime', figure: 'speaker', pair: true },
  { club: 'fiebre', text: 'SECANUCAS', look: 'lime', figure: 'speaker' },
  { club: 'fiebre', text: 'EL 10 ES LEPROSO', look: 'lime', figure: 'ten' },
  { club: 'fiebre', text: 'CORRÉ, PARLANTE', look: 'lime', figure: 'speaker' },
  { club: 'fiebre', text: 'ALIENTO SÍ · PARLANTES NO', look: 'bands' },
  { club: 'fiebre', text: 'ACÁ MANDA LA LEPRA', look: 'lime', figure: 'crest', pair: true },
  { club: 'fiebre', text: 'SECANUCA', look: 'spray' },
  { club: 'fiebre', text: 'D10S JUGÓ EN EL PARQUE', look: 'lime', figure: 'ten' },
  { club: 'fiebre', text: 'SINALIENTO', look: 'spray' },
  { club: 'fiebre', text: '23-5-2010 · TE FUISTE A LA B', look: 'lime' },
  { club: 'fiebre', text: 'PARLANTES', look: 'lime', figure: 'speaker', pair: true },
  { club: 'fiebre', text: 'LEPROSO DESDE LA CUNA', look: 'lime', figure: 'crest', pair: true },
  { club: 'fiebre', text: 'LA LEPRA', look: 'lime', figure: 'ten', pair: true },
  { club: 'fiebre', text: 'EL PARQUE ES ROJINEGRO', look: 'bands' },
  { club: 'fiebre', text: 'LEPRA MI BUEN AMIGO', look: 'bands' },
  { club: 'fiebre', text: 'ESTE BARRIO ES LEPROSO', look: 'lime' },
  { club: 'guerreros', text: 'PECHO FRÍO', look: 'lime', figure: 'penguin', pair: true },
  { club: 'guerreros', text: '23-11-97 · ABANDONARON', look: 'lime', figure: 'runaway' },
  { club: 'guerreros', text: 'LA PALOMITA · 19-12-71', look: 'lime', figure: 'header' },
  { club: 'guerreros', text: 'HIJO ETERNO', look: 'lime', figure: 'penguin' },
  { club: 'guerreros', text: 'EL CHE ES CANALLA', look: 'lime', figure: 'che' },
  { club: 'guerreros', text: 'ACÁ MANDA EL CANALLA', look: 'lime', figure: 'crest', pair: true },
  { club: 'guerreros', text: 'PECHO FRÍO', look: 'spray' },
  { club: 'guerreros', text: 'CANALLA 4 · FRÍO 0', look: 'lime', figure: 'penguin' },
  { club: 'guerreros', text: 'EL PADRE MÁS ANTIGUO', look: 'bands' },
  { club: 'guerreros', text: 'HIJOS NUESTROS · +18', look: 'spray' },
  { club: 'guerreros', text: 'EL DÍA DEL ABANDONO', look: 'lime', figure: 'runaway' },
  { club: 'guerreros', text: 'PINGÜINOS', look: 'lime', figure: 'penguin', pair: true },
  { club: 'guerreros', text: 'CANALLA DESDE LA CUNA', look: 'lime', figure: 'crest', pair: true },
  { club: 'guerreros', text: 'ARROYITO AZUL Y AMARILLO', look: 'bands' },
  { club: 'guerreros', text: 'LOS GUERREROS', look: 'lime', figure: 'che', pair: true },
  { club: 'guerreros', text: 'LA ACADEMIA', look: 'bands' },
  { club: null, text: 'NI UN PIBE MENOS', look: 'lime' },
  { club: null, text: 'EL 10 ES ROSARINO', look: 'bands' },
  { club: null, text: 'YANI TE AMO · EL COLO', look: 'spray' },
  { club: null, text: 'PROHIBIDO FIJAR CARTELES', look: 'lime' },
  { club: null, text: 'SIEMPRE EN NUESTRO CORAZÓN', look: 'lime' },
  { club: null, text: 'SE HACEN FLETES · CABALLITO', look: 'spray' },
  { club: null, text: 'ESCUELITA DE FÚTBOL · SÁBADOS 10 HS', look: 'lime' },
  { club: null, text: 'EL BARRIO NO SE RINDE', look: 'spray' },
]
export const ROWS = Math.ceil(DESIGNS.length / COLS)
/** Under the writing, the shield of each club on its own, for a whole wall. */
export const CRESTS: Readonly<Record<Club, number>> = { fiebre: DESIGNS.length, guerreros: DESIGNS.length + 1 }
export const CREST_ASPECT = 0.86
const CREST_H = 512
export const ATLAS_H = ROWS * CELL_H + CREST_H
/** Left, top, width and height of a design in the atlas (pixels). */
export function cellOf(design: number): readonly [number, number, number, number] {
  if (design >= DESIGNS.length) return [(design - DESIGNS.length) * CREST_H, ROWS * CELL_H, CREST_H * CREST_ASPECT, CREST_H]
  return [(design % COLS) * CELL_W, Math.floor(design / COLS) * CELL_H, CELL_W, CELL_H]
}
/**
 * Design for a wall: mostly the club that owns the block and now and then anybody else. The rival only gets to write where
 * neither rules: next to a ground nothing of theirs lasts.
 */
export function designFor(club: Club, seed: number, strength = 0): number {
  const roll = seed % 100
  const own = 74 + 18 * strength
  const from = roll < own ? (club === 'fiebre' ? 0 : OF_CLUB) : roll < own + 8 * (1 - strength) ? (club === 'fiebre' ? OF_CLUB : 0) : 2 * OF_CLUB
  return from + ((seed >>> 8) % (from === 2 * OF_CLUB ? DESIGNS.length - from : OF_CLUB))
}

const PAINT = { fiebre: ['#b3161b', '#17150f', '#f1ece0'], guerreros: ['#16399a', '#f1c21b', '#f6efd6'], none: ['#4c9ac4', '#f4f1e6', '#22303c'] } as const

function paint(g: CanvasRenderingContext2D, d: Design, k: number): void {
  let s = (k * 7919 + 13) >>> 0
  const rnd = (): number => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const [a, b, light] = PAINT[d.club ?? 'none']
  const [w, h] = [CELL_W, CELL_H]
  g.save()
  g.translate((k % COLS) * w, Math.floor(k / COLS) * h)
  g.beginPath()
  g.rect(0, 0, w, h)
  g.clip()
  const edge = (y: number): void => {
    // The brush leaves the border of the coat uneven.
    g.beginPath()
    g.moveTo(10, y)
    for (let x = 10; x <= w - 10; x += 26) g.lineTo(x, y + rnd() * 5)
    for (let x = w - 10; x >= 10; x -= 26) g.lineTo(x, h - 6 - rnd() * 5)
    g.fill()
  }
  if (d.look === 'bands') {
    g.fillStyle = a
    edge(6)
    g.fillStyle = b
    if (d.club) {
      g.fillRect(10, h * 0.5, w - 20, h * 0.45)
      g.fillRect(10, 8, w - 20, 9)
    } else {
      g.fillRect(10, h * 0.36, w - 20, h * 0.3)
    }
  } else if (d.look === 'lime') {
    g.fillStyle = d.club ? light : '#e9e5da'
    edge(8)
    if (d.club) {
      g.fillStyle = a
      g.fillRect(12, 10, w - 24, 13)
      g.fillStyle = b
      g.fillRect(12, 23, w - 24, 13)
    }
  }
  // The drawings go at the ends and the writing takes what is left.
  let [left, right] = [35, w - 35]
  if (d.figure) {
    const inks = { a, b, dark: d.club === 'guerreros' ? '#0c1c4e' : '#17150f', light }
    const scale = 0.8
    const y = h * 0.6
    const half = HALF[d.figure] * scale
    drawFigure(g, d.figure, 22 + half, y, scale, inks)
    left = 40 + half * 2
    if (d.pair) {
      drawFigure(g, d.figure, w - 22 - half, y, scale, inks, d.figure !== 'ten' && d.figure !== 'crest')
      right = w - 40 - half * 2
    }
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const spray = d.look === 'spray'
  const top = d.look === 'lime' && d.club ? 1.12 : 1.03
  let size = spray ? 104 : 116
  const font = (): string => (spray ? `italic 700 ${size}px "Comic Sans MS", "Marker Felt", "Segoe Script", cursive` : `900 ${size}px Impact, "Arial Narrow", "Arial Black", sans-serif`)
  g.font = font()
  while (g.measureText(d.text).width > right - left) {
    size -= 4
    g.font = font()
  }
  g.lineJoin = 'round'
  g.translate((left + right) / 2, (h / 2) * top)
  g.rotate((rnd() - 0.5) * 0.012)
  if (spray) {
    // A thick can: the line, its overspray and a few runs.
    g.shadowColor = a
    g.shadowBlur = 12
    g.fillStyle = a
    g.fillText(d.text, 0, 0)
    g.shadowBlur = 0
    for (let i = 0; i < 9; i++) g.fillRect((rnd() - 0.5) * g.measureText(d.text).width, size * 0.2, 2.5, 14 + rnd() * 30)
  } else {
    if (d.look === 'bands') {
      g.lineWidth = 14
      g.strokeStyle = d.club === 'guerreros' ? '#0c1c4e' : '#120f0c'
      g.strokeText(d.text, 0, 0)
      g.fillStyle = d.club ? light : b
    } else g.fillStyle = d.club ? a : '#2b4f73'
    g.fillText(d.text, 0, 0)
  }
  g.restore()
}

let made: MeshStandardMaterial | null = null
export function muralMaterial(): MeshStandardMaterial {
  if (made) return made
  const c = document.createElement('canvas')
  c.width = COLS * CELL_W
  c.height = ATLAS_H
  const g = c.getContext('2d')
  if (g) {
    DESIGNS.forEach((d, k) => paint(g, d, k))
    for (const club of ['fiebre', 'guerreros'] as const) {
      const [x, y, w, h] = cellOf(CRESTS[club])
      shield(g, x + 16, y + 16, w - 32, h - 32, false, club)
    }
    // Sun, damp and plaster coming off.
    g.globalCompositeOperation = 'destination-out'
    let s = 77
    const rnd = (): number => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
    for (let i = 0; i < 4900; i++) {
      g.globalAlpha = 0.12 + rnd() * 0.4
      const r = 1 + rnd() * rnd() * 11
      g.beginPath()
      g.ellipse(rnd() * c.width, rnd() * c.height, r, r * (0.4 + rnd()), rnd() * 3, 0, 7)
      g.fill()
    }
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  made = new MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  made.defines = { ...made.defines, RELIEF_LEVEL: '' }
  return made
}

/** Rows of [x, y, z, yaw, width, height, design, lift] → quads on the wall. */
export function muralMesh(rows: readonly number[]): { position: Float32Array; normal: Float32Array; color: Float32Array; uv: Float32Array; lift: Float32Array; index: Uint32Array } {
  const n = rows.length / 8
  const out = { position: new Float32Array(n * 12), normal: new Float32Array(n * 12), color: new Float32Array(n * 12).fill(1), uv: new Float32Array(n * 8), lift: new Float32Array(n * 4), index: new Uint32Array(n * 6) }
  for (let i = 0; i < n; i++) {
    const [x, y, z, yaw, w, h, design, lift] = rows.slice(i * 8, i * 8 + 8) as [number, number, number, number, number, number, number, number]
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)]
    const [left, top, wide, high] = cellOf(design)
    ;[[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([a = 0, b = 0], k) => {
      const at = i * 4 + k
      out.position.set([x + (nz * a * w) / 2, y + b * h, z - (nx * a * w) / 2], at * 3)
      out.normal.set([nx, 0, nz], at * 3)
      out.uv.set([(left + ((a + 1) / 2) * wide) / (COLS * CELL_W), 1 - (top + (1 - b) * high) / ATLAS_H], at * 2)
      out.lift[at] = lift
    })
    out.index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6)
  }
  return out
}
