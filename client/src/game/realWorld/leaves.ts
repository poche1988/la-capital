import { CanvasTexture } from 'three'
import { createRng } from '../world/rng'

/** Irregular sunlit leaf clusters break up the silhouette of nearby trees. */
function leaves() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')!
  const random = createRng(152)
  for (let i = 0; i < 164; i++) {
    const a = random() * Math.PI * 2
    const radius = Math.sqrt(random()) * 108
    const x = Math.cos(a) * radius
    const y = Math.sin(a) * radius
    for (let j = 0; j < 26; j++) {
      const light = 70 - y * 0.15 + random() * 18
      g.fillStyle = 'hsl(74 42% ' + light + '%)'
      g.beginPath()
      g.ellipse(128 + x + random() * 26 - 13, 128 + y + random() * 24 - 12, 6, 2.8, random() * Math.PI, 0, Math.PI * 2)
      g.fill()
    }
  }
  return new CanvasTexture(canvas)
}

export const leafMap = leaves()
