/**
 * Drawings that go with the taunts on the walls (murals.ts, docs/BARRIOS.md), as somebody with a stencil and two cans would do
 * them. Each fills a box 170 high, centred on x = 0, from y = -85 to 85.
 */
export type Figure = 'speaker' | 'ten' | 'penguin' | 'header' | 'che' | 'runaway' | 'crest'
import { shield } from './crest'

type G = CanvasRenderingContext2D
export interface Inks { readonly a: string; readonly b: string; readonly dark: string; readonly light: string }

/** Half the width each takes. */
export const HALF: Readonly<Record<Figure, number>> = { speaker: 78, ten: 78, penguin: 58, header: 118, che: 72, runaway: 78, crest: 66 }

const shape = (g: G, fill: string, path: () => void): void => {
  g.fillStyle = fill
  g.beginPath()
  path()
  g.fill()
}
const line = (g: G, ink: string, width: number, points: readonly number[]): void => {
  g.strokeStyle = ink
  g.lineWidth = width
  g.beginPath()
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!)
  g.stroke()
}

/** Loudspeaker in the colours of the other side, running for its life, crossed out. */
function speaker(g: G, k: Inks): void {
  line(g, k.dark, 10, [-8, 38, -30, 52, -54, 44])
  line(g, k.dark, 10, [10, 38, 28, 56, 20, 78, 36, 78])
  line(g, k.dark, 8, [-26, 0, -52, 12, -62, -6])
  line(g, k.dark, 8, [28, -4, 50, 8, 62, -12])
  g.save()
  g.rotate(0.12)
  shape(g, k.dark, () => g.roundRect(-34, -80, 68, 122, 8))
  shape(g, '#1c3f9f', () => g.rect(-28, -74, 56, 55))
  shape(g, '#f0bd1a', () => g.rect(-28, -19, 56, 55))
  for (const [y, r] of [[-54, 13], [6, 23]] as const) {
    shape(g, k.dark, () => g.arc(0, y, r, 0, 7))
    shape(g, '#8d8d8d', () => g.arc(0, y, r * 0.62, 0, 7))
    shape(g, k.dark, () => g.arc(0, y, r * 0.28, 0, 7))
  }
  g.restore()
  for (const y of [-40, -18, 4]) line(g, k.dark, 5, [-76, y, -50, y])
  g.strokeStyle = '#d3151c'
  g.lineWidth = 11
  g.beginPath()
  g.arc(2, -8, 70, 0, 7)
  g.stroke()
  line(g, '#d3151c', 11, [-47, -57, 51, 41])
}

/** The ten with his curls, chest out, in the halved shirt of 1993. Lettering only, no trade mark drawn. */
function ten(g: G, k: Inks): void {
  const body = (): void => {
    g.moveTo(-16, -22)
    g.quadraticCurveTo(-54, -16, -66, 6)
    g.lineTo(-74, 86)
    g.lineTo(74, 86)
    g.lineTo(66, 6)
    g.quadraticCurveTo(54, -16, 16, -22)
  }
  shape(g, '#c0141c', body)
  g.save()
  g.beginPath()
  body()
  g.clip()
  shape(g, '#141214', () => g.rect(0, -40, 90, 130))
  g.restore()
  g.strokeStyle = k.dark
  g.lineWidth = 4
  g.beginPath()
  body()
  g.stroke()
  // Neck, face in the shade of the stencil, and the hair.
  shape(g, k.dark, () => g.rect(-13, -36, 26, 20))
  for (const [x, y, r] of [[0, -62, 22], [-18, -66, 13], [18, -66, 13], [-22, -50, 12], [22, -50, 12], [-10, -74, 12], [10, -74, 12], [-20, -38, 9], [20, -38, 9]] as const) shape(g, k.dark, () => g.arc(x, y, r, 0, 7))
  shape(g, k.light, () => {
    g.moveTo(-12, -62)
    g.quadraticCurveTo(0, -68, 12, -62)
    g.lineTo(13, -46)
    g.quadraticCurveTo(8, -31, 0, -30)
    g.quadraticCurveTo(-8, -31, -13, -46)
  })
  line(g, k.dark, 3.5, [-10, -55, -3, -54])
  line(g, k.dark, 3.5, [3, -54, 10, -55])
  line(g, k.dark, 3, [0, -52, -2, -45, 2, -44])
  line(g, k.dark, 3, [-5, -38, 5, -38])
  g.fillStyle = '#fff'
  g.font = '900 25px "Arial Black", Arial, sans-serif'
  g.fillText('YAMAHA', 0, 17, 112)
  g.font = '900 46px Impact, "Arial Black", sans-serif'
  g.fillText('10', 0, 56)
}

/** What a cold chest looks like. */
function penguin(g: G, k: Inks): void {
  shape(g, '#e8912a', () => {
    g.ellipse(-20, 78, 18, 7, 0, 0, 7)
    g.ellipse(20, 78, 18, 7, 0, 0, 7)
  })
  shape(g, '#17181c', () => g.ellipse(-44, 16, 11, 38, 0.35, 0, 7))
  shape(g, '#17181c', () => g.ellipse(44, 16, 11, 38, -0.35, 0, 7))
  shape(g, '#17181c', () => g.ellipse(0, 12, 42, 66, 0, 0, 7))
  shape(g, '#17181c', () => g.arc(0, -50, 31, 0, 7))
  shape(g, '#f4f4f0', () => g.ellipse(0, 24, 29, 50, 0, 0, 7))
  shape(g, '#f4f4f0', () => {
    g.arc(-11, -52, 13, 0, 7)
    g.arc(11, -52, 13, 0, 7)
  })
  for (const x of [-9, 9]) shape(g, '#17181c', () => g.arc(x, -52, 5, 0, 7))
  shape(g, '#e8912a', () => {
    g.moveTo(-9, -43)
    g.lineTo(9, -43)
    g.lineTo(0, -30)
  })
  // A scarf of the neighbours of the park.
  shape(g, '#c0141c', () => g.roundRect(-34, -27, 68, 13, 6))
  shape(g, '#141214', () => g.rect(0, -27, 30, 13))
  shape(g, '#c0141c', () => g.rect(16, -18, 13, 36))
  for (const [x, y] of [[-54, -56], [52, -62], [-52, -20]] as const) for (let i = 0; i < 3; i++) line(g, k.a, 3, [x - 9 * Math.cos((i * Math.PI) / 3), y - 9 * Math.sin((i * Math.PI) / 3), x + 9 * Math.cos((i * Math.PI) / 3), y + 9 * Math.sin((i * Math.PI) / 3)])
}

/** The diving header of 19 December 1971. */
function header(g: G, k: Inks): void {
  const skin = '#c98d62'
  // Legs behind, body flat in the air, arms out.
  line(g, skin, 15, [-34, 4, -72, -14, -104, 0])
  line(g, skin, 15, [-32, 14, -70, 24, -100, 44])
  line(g, k.dark, 17, [-98, 0, -110, -2])
  line(g, k.dark, 17, [-95, 41, -107, 46])
  line(g, '#1b3370', 30, [-46, 6, -22, 4])
  g.save()
  g.translate(8, -4)
  g.rotate(-0.12)
  shape(g, '#1c3f9f', () => g.roundRect(-34, -20, 74, 40, 14))
  for (let i = 0; i < 3; i++) shape(g, '#f0bd1a', () => g.rect(-22 + i * 22, -20, 10, 40))
  g.restore()
  line(g, skin, 11, [30, 8, 38, 40, 62, 52])
  line(g, skin, 11, [28, -18, 14, -46, 34, -66])
  shape(g, skin, () => g.arc(62, -16, 17, 0, 7))
  shape(g, k.dark, () => g.arc(58, -22, 18, 2.4, 6.1))
  shape(g, '#f4f4f0', () => g.arc(98, -26, 17, 0, 7))
  g.strokeStyle = k.dark
  g.lineWidth = 3
  g.beginPath()
  g.arc(98, -26, 17, 0, 7)
  g.stroke()
  shape(g, k.dark, () => {
    for (let i = 0; i < 5; i++) g.lineTo(98 + 7 * Math.sin(i * 1.257), -26 - 7 * Math.cos(i * 1.257))
  })
  for (const y of [-34, 14, 60]) line(g, k.a, 4, [-116, y + 8, -86, y + 4])
}

/** Beret, star, beard and long hair: the most painted supporter of Arroyito. */
function che(g: G, k: Inks): void {
  shape(g, k.dark, () => {
    g.moveTo(-40, -34)
    g.quadraticCurveTo(-62, 20, -44, 52)
    g.quadraticCurveTo(-20, 86, 0, 86)
    g.quadraticCurveTo(24, 86, 46, 50)
    g.quadraticCurveTo(62, 14, 42, -34)
  })
  shape(g, k.light, () => {
    g.moveTo(-26, -30)
    g.lineTo(28, -30)
    g.quadraticCurveTo(34, 8, 22, 30)
    g.quadraticCurveTo(10, 20, 0, 21)
    g.quadraticCurveTo(-10, 20, -20, 30)
    g.quadraticCurveTo(-34, 6, -26, -30)
  })
  shape(g, k.dark, () => {
    g.moveTo(-46, -30)
    g.quadraticCurveTo(-62, -58, -30, -74)
    g.quadraticCurveTo(16, -92, 48, -62)
    g.quadraticCurveTo(62, -44, 44, -30)
    g.quadraticCurveTo(0, -42, -46, -30)
  })
  shape(g, k.b, () => {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 5 : 12
      g.lineTo(2 + r * Math.sin((i * Math.PI) / 5), -56 - r * Math.cos((i * Math.PI) / 5))
    }
  })
  line(g, k.dark, 6, [-22, -16, -6, -13])
  line(g, k.dark, 6, [6, -13, 22, -16])
  for (const x of [-13, 14]) shape(g, k.dark, () => g.ellipse(x, -6, 5, 3.5, 0, 0, 7))
  line(g, k.dark, 4, [0, -8, -4, 8, 5, 9])
  line(g, k.dark, 7, [-14, 18, 0, 14, 15, 18])
  line(g, k.light, 3, [-8, 28, 8, 28])
}

/** Leaving the pitch before the end. */
function runaway(g: G, k: Inks): void {
  shape(g, k.dark, () => g.arc(22, -58, 16, 0, 7))
  g.save()
  g.rotate(0.28)
  shape(g, '#c0141c', () => g.roundRect(-20, -42, 20, 60, 6))
  shape(g, '#141214', () => g.roundRect(0, -42, 20, 60, 6))
  g.restore()
  line(g, k.dark, 11, [18, -34, 46, -18, 62, -38])
  line(g, k.dark, 11, [2, -36, -26, -20, -44, -2])
  line(g, k.dark, 14, [-6, 16, 26, 34, 14, 70, 34, 74])
  line(g, k.dark, 14, [-10, 16, -32, 42, -66, 40])
  for (const y of [-50, -26, 14]) line(g, k.a, 5, [-76, y, -50, y])
}

const crest = (g: G, k: Inks): void => shield(g, -58, -80, 116, 140, false, k.b === '#f1c21b' ? 'guerreros' : 'fiebre')

const DRAW: Readonly<Record<Figure, (g: G, k: Inks) => void>> = { speaker, ten, penguin, header, che, runaway, crest }
export function drawFigure(g: G, figure: Figure, x: number, y: number, scale: number, inks: Inks, mirrored = false): void {
  g.save()
  g.translate(x, y)
  g.scale(mirrored ? -scale : scale, scale)
  g.lineJoin = g.lineCap = 'round'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  DRAW[figure](g, inks)
  g.restore()
}
