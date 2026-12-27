import { NodeMaterial, SpriteNodeMaterial, type NodeBuilder } from 'three/webgpu'
import { Fn, If, attribute, cameraViewMatrix, float, floor, int, ivec2, min, modelWorldMatrix, modelWorldMatrixInverse, normalWorldGeometry, positionLocal, positionPrevious, positionWorld, step, textureLoad, uniform, varyingProperty, vec2, vec3, vec4, vertexStage } from 'three/tsl'
import { TILE } from '../../world/relief'
import { ATLAS, reliefFrame, reliefTextures } from '../realWorld/reliefWarp'

/** WebGPU twin of realWorld/reliefWarp.ts: node materials lift every vertex with the ground under it. */

/* eslint-disable @typescript-eslint/no-explicit-any -- TSL's typings are looser than its runtime; nodes are composed as `any`. */
type N = any

const frame: N = uniform(reliefFrame)
/** How far this vertex was lifted. */
const lifted: N = varyingProperty('float', 'vReliefLift')

/** One facet of the ground: two triangles per cell, as in the GLSL. */
function facet(map: N, origin: N, g: N, cells: number): N {
  const q = min(floor(g), vec2(cells - 1)).toVar()
  const f = g.sub(q).toVar()
  const i = origin.add(ivec2(q)).toVar()
  const at = (x: number, z: number): N => textureLoad(map, i.add(ivec2(x, z))).r
  const b = at(1, 0).toVar()
  const c = at(0, 1).toVar()
  const a = at(0, 0)
  const d = at(1, 1)
  const near = a.add(b.sub(a).mul(f.x)).add(c.sub(a).mul(f.y))
  const far = d.add(c.sub(d).mul(f.x.oneMinus())).add(b.sub(d).mul(f.y.oneMinus()))
  return f.x.add(f.y).lessThanEqual(1).select(near, far)
}

/** Height of the ground at a point of the flat map. */
export const reliefNode: N = Fn(([p]: N[]) => {
  const height: N = float(0).toVar()
  If(frame.z.greaterThan(0.5), () => {
    const s: N = p.div(250).sub(frame.xy).clamp(vec2(0), frame.zw.sub(1e-4)).toVar()
    const k: N = floor(s).toVar()
    const f: N = s.sub(k).toVar()
    const tile: N = int((textureLoad(reliefTextures.index, ivec2(k)) as N).r).toVar()
    If(tile.lessThan(0), () => {
      height.assign(facet(reliefTextures.coarse, ivec2(k).mul(10), f.mul(10), 10))
    }).Else(() => {
      height.assign(facet(reliefTextures.atlas, ivec2(tile.mod(ATLAS), tile.div(ATLAS)).mul(TILE), f.mul(50), 50))
    })
  })
  return height
})

/** Where the fragment is on the flat map the game reasons in. */
export const flatPosition: N = positionWorld.sub(vec3(0, lifted, 0))

/** Slope of the ground along x and z for surfaces that lie on it; zero for walls, props and level pieces. */
export const groundSlope = (level: boolean, ground: () => boolean): N =>
  Fn((builder: NodeBuilder) => {
    const instanced = (builder.object as { isInstancedMesh?: boolean }).isInstancedMesh
    if (level || (instanced && !ground())) return vec2(0)
    const at = (x: number, z: number): N => reliefNode(flatPosition.xz.add(vec2(x, z)))
    const slope = vec2(at(4, 0).sub(at(-4, 0)), at(0, 4).sub(at(0, -4))).div(8)
    return vertexStage(slope.mul(step(0.6, (normalWorldGeometry as N).y)))
  })()

interface Pass {
  readonly object: { isQuadMesh?: boolean }
  readonly geometry: { hasAttribute(name: string): boolean }
  readonly material: { vertexNode: unknown; name: string; userData: { noRelief?: boolean } }
  needsPreviousData(): boolean
}

const proto = NodeMaterial.prototype as unknown as { setupPosition(builder: Pass): N }
const stock = proto.setupPosition
proto.setupPosition = function (this: Pass['material'], builder) {
  const local = stock.call(this, builder)
  // Not for screen passes, environment maps or the sky dome.
  if (this.vertexNode || this.userData.noRelief || builder.object.isQuadMesh || this.name.includes('PMREM')) return local
  // Buildings and bridges carry their own level, in the colour and shadow passes alike.
  const lift = builder.geometry.hasAttribute('aLift') ? attribute('aLift', 'float') : reliefNode((modelWorldMatrix as N).mul(vec4(positionLocal, 1)).xz)
  lifted.assign(lift)
  const up = (modelWorldMatrixInverse as N).mul(vec4(0, lifted, 0, 0)).xyz.toVar()
  ;(positionLocal as N).addAssign(up)
  if (builder.needsPreviousData()) (positionPrevious as N).addAssign(up)
  return local
}

const sprite = SpriteNodeMaterial.prototype as unknown as { setupPositionView(builder: unknown): N }
const stockView = sprite.setupPositionView
sprite.setupPositionView = function (builder) {
  // A sprite goes up as a whole, with the ground under its centre.
  const at = (modelWorldMatrix as N).mul(vec4(0, 0, 0, 1)).xz
  return stockView.call(this, builder).add((cameraViewMatrix as N).mul(vec4(0, reliefNode(at), 0, 0)))
}
