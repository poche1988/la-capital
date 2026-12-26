import { Color } from 'three'
import { openings, CELL_H, ATLAS_COLS, Bay, BAY_WIDTH, cellUV, facadeFinish, FINISH_STRIDE, STOREY_HEIGHT } from './facadeAtlas'
import { FACADES, hashString } from './mesh'
import type { ChunkBuilding } from './types'

export interface FacadeMesh {
  readonly positions: Float32Array
  readonly colors: Float32Array
  readonly uvs: Float32Array
  /** One id per bay (which windows are lit at night) plus the wall finish times FINISH_STRIDE. */
  readonly bays: Float32Array
}

/** Fraction of wall colour kept at the ground; cheap ambient occlusion, as in the flat-coloured walls. */
const BASE_SHADE = 0.78
const MAX_STOREYS = 12

function signedArea(pts: readonly (readonly [number, number])[]): number {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i] ?? [0, 0]
    const [x1, z1] = pts[(i + 1) % pts.length] ?? [0, 0]
    a += x0 * z1 - x1 * z0
  }
  return a / 2
}

/**
 * Walls cut into bays (about 3.5 m wide) and storeys (about 3.2 m high), each bay a quad mapped to one cell of the facade atlas:
 * a door or shop window on the ground floor, windows and balconies above. Deterministic per building id.
 */
export type Details = Record<'Reveal' | 'Garage' | 'Condenser' | 'Tank', number[]>

function tankFits(pts: [number, number][], x: number, z: number) {
  let inside = false
  for (let i = 0; i < pts.length; i++) {
    const [a,b] = pts[i]!
    const [u,v] = pts[(i+1)%pts.length]!
    const dx = u-a, dz = v-b
    const t = Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz || 1)))
    if (Math.hypot(x-a-t*dx,z-b-t*dz) < 1.1) return false
    if ((b>z)!==(v>z) && x < a+dx*(z-b)/dz) inside = !inside
  }
  return inside
}

export function buildFacades(buildings: readonly ChunkBuilding[], modules?: { balconies: number[]; shops: number[]; details?: Details }): FacadeMesh {
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const bays: number[] = []
  let bayId = 0
  const tint = new Color()

  for (const b of buildings) {
    const pts: [number, number][] = []
    for (let i = 0; i + 1 < b.footprint.length; i += 2) pts.push([b.footprint[i] ?? 0, b.footprint[i + 1] ?? 0])
    if (pts.length < 3) continue
    const seed = hashString(b.id)
    const col = seed % ATLAS_COLS
    tint.set(FACADES[seed % FACADES.length] ?? FACADES[0])
    const storeys = Math.max(1, Math.min(MAX_STOREYS, Math.round(b.height / STOREY_HEIGHT)))
    const storeyH = b.height / storeys
    const retail = (seed >>> 5) % 3 === 0
    const balconies = (seed >>> 9) % 2 === 0
    const kit = modules?.details
    if (kit && b.height >= 11 && seed % 3) {
      const x = pts.reduce((sum,p)=>sum+p[0],0)/pts.length
      const z = pts.reduce((sum,p)=>sum+p[1],0)/pts.length
      if (tankFits(pts,x,z)) kit.Tank.push(x,b.height+.16,z,0,1,1)
    }
    const flip = signedArea(pts) > 0 // keeps the texture reading left-to-right from outside
    const doorEdge = (seed >>> 3) % pts.length
    const finish = facadeFinish(seed, storeys) * FINISH_STRIDE

    let bay = 0
    let bayBase = 0
    const vertex = (x: number, y: number, z: number, u: number, v: number, shade: number): void => {
      positions.push(x, y, z)
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
      uvs.push(u, v)
      bays.push(finish + bay)
    }

    for (let e = 0; e < pts.length; e++) {
      const [x0, z0] = pts[e] ?? [0, 0]
      const [x1, z1] = pts[(e + 1) % pts.length] ?? [0, 0]
      const length = Math.hypot(x1 - x0, z1 - z0)
      if (length < 0.5) continue
      const bayCount = Math.max(1, Math.round(length / BAY_WIDTH))
      const doorBay = e === doorEdge ? Math.floor(bayCount / 2) : -1
      for (let k = 0; k < bayCount; k++) {
        const ta = k / bayCount
        const tb = (k + 1) / bayCount
        bayBase = (bayId = (bayId + 1) % 4096) + (seed % 97) * 0.37
        const [ax, az] = [x0 + (x1 - x0) * ta, z0 + (z1 - z0) * ta]
        const [bx, bz] = [x0 + (x1 - x0) * tb, z0 + (z1 - z0) * tb]
        for (let s = 0; s < storeys; s++) {
          bay = bayBase + s * 131.17
          const row =
            s === 0
              ? k === doorBay
                ? Bay.Door
                : retail
                  ? Bay.Shop
                  : Bay.Window
              : balconies && (k + s) % 2 === 0
                ? Bay.Balcony
                : Bay.Window
          // Each module is centred at the base of its bay, with local +Z facing the street.
          if (modules && length / bayCount >= 2 && (row === Bay.Shop || row === Bay.Balcony)) {
            const target = row === Bay.Shop ? modules.shops : modules.balconies
            const sign = flip ? -1 : 1
            target.push((ax + bx) / 2, s * storeyH, (az + bz) / 2,
              Math.atan2(sign * (az - bz), sign * (bx - ax)), length / bayCount, storeyH / STOREY_HEIGHT)
          }
          const width = length / bayCount
          if (kit && width >= 2.4 && row === Bay.Window) {
            const sign = flip ? -1 : 1
            const yaw = Math.atan2(sign*(az-bz),sign*(bx-ax))
            const x = (ax+bx)/2, z = (az+bz)/2
            if (!s && storeys <= 2 && e === doorEdge && k === doorBay-1 && width >= 3) {
              kit.Garage.push(x,0,z,yaw,width,storeyH/STOREY_HEIGHT)
            } else {
              const [w,h] = openings[col]!
              kit.Reveal.push(x,(s+.5+4/CELL_H-h/2)*storeyH,z,yaw,w*width,h*storeyH)
              if (s && width >= 3.3 && (seed+k+s)%4 === 0) {
                kit.Condenser.push(x+Math.cos(yaw)*width*.35,(s+.23)*storeyH,z-Math.sin(yaw)*width*.35,yaw,1,1)
              }
            }
          }
          const uv = cellUV(row === Bay.Shop ? (col + k * 3 + e) % ATLAS_COLS : col, row)
          const [ul, ur] = flip ? [uv.u1, uv.u0] : [uv.u0, uv.u1]
          const [y0, y1] = [s * storeyH, (s + 1) * storeyH]
          const [shadeLo, shadeHi] = s === 0 ? [BASE_SHADE, 1] : [1, 1]
          // triangle a-b-c and a-c-d, counter-clockwise like the collision walls
          vertex(ax, y0, az, ul, uv.vBottom, shadeLo)
          vertex(bx, y0, bz, ur, uv.vBottom, shadeLo)
          vertex(bx, y1, bz, ur, uv.vTop, shadeHi)
          vertex(ax, y0, az, ul, uv.vBottom, shadeLo)
          vertex(bx, y1, bz, ur, uv.vTop, shadeHi)
          vertex(ax, y1, az, ul, uv.vTop, shadeHi)
        }
      }
    }
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), uvs: new Float32Array(uvs), bays: new Float32Array(bays) }
}
