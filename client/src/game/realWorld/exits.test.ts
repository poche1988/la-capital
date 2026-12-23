import { describe, expect, it } from 'vitest'
import { pitchFrame, stadiumModel } from './stadiums'
import type { StadiumInfo } from './types'

const info = { id: 'w462624889', x: 49, z: 2340, pitch: [14, 2287.5, 14, 2392.5, 84, 2392.5, 84, 2287.5] } as unknown as StadiumInfo

describe('El Coloso corner exits', () => {
  const f = pitchFrame(info)
  const model = stadiumModel(info)
  const cos = Math.cos(f.yaw)
  const sin = Math.sin(f.yaw)
  const world = (x: number, z: number): [number, number] => [f.cx + x * cos + z * sin, f.cz - x * sin + z * cos]
  const blocker = (wx: number, wz: number, radius: number): string | undefined => {
    for (const c of model.colliders) {
      if (c.position[1] - c.halfExtents[1] > 1.8 || c.position[1] + c.halfExtents[1] < 0.2) continue
      const [dx, dz] = [wx - c.position[0], wz - c.position[2]]
      const [lx, lz] = [dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw), dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)]
      if (Math.abs(lx) < c.halfExtents[0] + radius && Math.abs(lz) < c.halfExtents[2] + radius) return JSON.stringify(c)
    }
    return undefined
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    it(`lets a player walk from the pitch through the corner door (${sx},${sz})`, () => {
      const r = Math.SQRT1_2
      const [cx, cz] = [sx * (f.length / 2 + 8 - 14), sz * (f.width / 2 + 7 - 14)]
      for (let t = 8; t <= 34; t += 0.5) {
        const [wx, wz] = world(cx + t * r * sx, cz + t * r * sz)
        expect(blocker(wx, wz, 0.4), `blocked at radius ${t}`).toBeUndefined()
      }
    })
  }
})
