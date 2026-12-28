import type { Box } from '../world/types'
import { villasIn } from './barrios'
import { footprintIndex } from './streetFurniture'
import { hashString } from './mesh'
import type { ChunkData } from './types'

/** Washing lines, power cables hung from house to house, stacks of brick, tyres and the red shrines of the Gauchito Gil. */
const CLOTHES = ['#c8423b', '#2f5f9e', '#e6e2d8', '#e0b43c', '#3f7d56', '#d98aa4', '#252a33', '#7fb4cf'] as const

export function villaProps(chunks: readonly ChunkData[]): Box[] {
  const out: Box[] = []
  for (const c of chunks) {
    if (!villasIn(c.cx, c.cz).length) continue
    const occupied = footprintIndex(c.buildings)
    for (const b of c.buildings) {
      if (!b.id.startsWith('v')) continue
      const seed = hashString(b.id)
      const f = b.footprint
      // Out of the front (first edge) or the back (third).
      const side = seed % 2 ? 0 : 4
      const [ax, az, bx, bz] = [f[side]!, f[side + 1]!, f[side + 2]!, f[side + 3]!]
      const l = Math.hypot(bx - ax, bz - az)
      const [ux, uz] = [(bx - ax) / l, (bz - az) / l]
      const [nx, nz] = [uz, -ux]
      const yaw = Math.atan2(ux, uz)
      const at = (t: number, d: number): [number, number] => [ax + ux * l * t + nx * d, az + uz * l * t + nz * d]
      const kind = (seed >>> 6) % 14
      const [mx, mz] = at(0.5, 0.7)
      if (occupied(mx, mz)) continue
      if (kind < 4) {
        out.push({ position: [mx, 2.02, mz], scale: [0.015, 0.015, l * 0.9], color: '#4a4a4a', rot: [0, yaw, 0] })
        for (let k = 0; k < 5; k++) {
          const [x, z] = at(0.16 + k * 0.17, 0.7)
          const h = 0.45 + ((seed >>> k) % 4) * 0.12
          out.push({ position: [x, 2 - h / 2, z], scale: [0.03, h, 0.42 + ((seed >>> (k + 3)) % 3) * 0.1], color: CLOTHES[(seed >>> (k * 3)) % CLOTHES.length]!, rot: [0, yaw, 0] })
        }
      } else if (kind === 4) {
        const [x, z] = at(0.2, 0.45)
        for (let k = 0; k < 3; k++) out.push({ position: [x, 0.13 + k * 0.24, z], scale: [0.6 - k * 0.05, 0.24, 0.95 - k * 0.2], color: k % 2 ? '#b5694a' : '#a85e42', rot: [0, yaw, 0] })
      } else if (kind === 5) {
        const [x, z] = at(0.8, 0.45)
        for (let k = 0; k < 3; k++) out.push({ position: [x, 0.11 + k * 0.2, z], scale: [0.6, 0.18, 0.6], color: '#1f2022', rot: [0, yaw + k * 0.4, 0] })
      } else if (kind === 6 && (seed >>> 12) % 5 === 0) {
        const [x, z] = at(0.5, 0.5)
        out.push({ position: [x, 0.5, z], scale: [0.6, 1, 0.8], color: '#b3171b', rot: [0, yaw, 0] })
        out.push({ position: [x, 1.05, z], scale: [0.75, 0.1, 0.95], color: '#8c1216', rot: [0, yaw, 0] })
        for (const s of [-1, 1]) {
          const [px, pz] = [x + ux * s * 0.7, z + uz * s * 0.7]
          out.push({ position: [px, 1.1, pz], scale: [0.03, 2.2, 0.03], color: '#6b5a44', rot: [0, yaw, 0] }, { position: [px, 1.95, pz + 0.02], scale: [0.02, 0.4, 0.6], color: '#d11f24', rot: [0, yaw, 0] })
        }
      }
      // A cable across to the next house, seen from every passage.
      if ((seed >>> 16) % 3 === 0) {
        const [x, z] = at(0.5, 1.6)
        out.push({ position: [x, 2.75, z], scale: [0.02, 0.02, 4.4], color: '#26282b', rot: [0.06, yaw + 1.2, 0] })
      }
    }
  }
  return out
}
