import type { BufferGeometry, DirectionalLight, InstancedBufferGeometry, InstancedMesh, InterleavedBufferAttribute, Light, Mesh, MeshStandardMaterial, Object3D, Scene } from 'three'

/**
 * The first time a kind of thing is drawn its shader is compiled, and the game stops for as long as that takes: up to
 * a third of a second for the first motorbike to turn a corner. While the loading screen is up, one of each kind in the
 * scene is drawn once, also if it is hidden or out of sight. Only one: drawing all of them fills the memory.
 */
const warmed = new Set<string>()

const drawable = (o: Object3D): o is Mesh => 'material' in o && 'geometry' in o && !!(o as Mesh).geometry && !!(o as Mesh).material && !Array.isArray((o as Mesh).material)

/** How the vertices lie in memory is part of what is compiled. */
const layoutOf = ({ attributes }: BufferGeometry): string =>
  Object.keys(attributes)
    .sort()
    .map((name) => {
      const a = attributes[name] as InterleavedBufferAttribute
      return name + a.itemSize + a.normalized + a.array.constructor.name + (a.data?.stride ?? '')
    })
    .join()

/** What decides which shader `o` needs. Two with the same answer share it. */
export function kindOf(o: Mesh): string {
  const m = o.material as MeshStandardMaterial & { isNodeMaterial?: boolean }
  const own = m.isNodeMaterial ? m.uuid : [m.side, m.transparent, m.vertexColors, m.depthWrite, m.alphaTest > 0, m.blending, !!m.map, !!m.normalMap, !!m.roughnessMap, !!m.emissiveMap, !!m.alphaMap].join()
  const i = o as Partial<InstancedMesh>
  return [o.type, m.type, own, o.castShadow, o.receiveShadow, !!i.isInstancedMesh, !!i.instanceColor, layoutOf(o.geometry)].join('|')
}

export interface Reveal {
  show(): void
  hide(): void
}

/** Batches waiting for their first dog, drop or bullet get one, without size. */
function fill(o: Mesh, changes: Reveal[]): void {
  const batch = o as unknown as InstancedMesh
  if (batch.isInstancedMesh && batch.count === 0 && batch.instanceMatrix.count > 0)
    changes.push({ show: () => void (batch.count = 1), hide: () => void (batch.count = 0) })
  const g = o.geometry as InstancedBufferGeometry
  if (g.isInstancedBufferGeometry && g.instanceCount === 0)
    changes.push({ show: () => void (g.instanceCount = 1), hide: () => void (g.instanceCount = 0) })
  const { start, count } = g.drawRange
  if (count === 0 && (g.index ?? g.attributes.position)?.count)
    changes.push({ show: () => g.setDrawRange(0, 3), hide: () => g.setDrawRange(start, 0) })
}

/** One of each kind that has never been drawn, with how to bring them out and put them back; null if there is none. */
export function revealNew(scene: Scene): Reveal | null {
  const changes: Reveal[] = []
  const hidden = new Set<Object3D>()
  const suns: DirectionalLight[] = []
  const path: Object3D[] = []
  let fresh = false
  /** A hidden branch with lights stays hidden: another number of lights is another shader for everything. */
  const lit = (o: Object3D): boolean => (o as Light).isLight || o.children.some(lit)
  const visit = (o: Object3D): void => {
    if ((o as DirectionalLight).isDirectionalLight && o.castShadow) suns.push(o as DirectionalLight)
    if (!o.visible && lit(o)) return
    path.push(o)
    if (drawable(o)) {
      const kind = kindOf(o)
      if (!warmed.has(kind)) {
        warmed.add(kind)
        fresh = true
        if (o.frustumCulled) changes.push({ show: () => void (o.frustumCulled = false), hide: () => void (o.frustumCulled = true) })
        fill(o, changes)
        for (const above of path) if (!above.visible) hidden.add(above)
      }
    }
    for (const child of o.children) visit(child)
    path.pop()
  }
  for (const child of scene.children) visit(child)
  if (!fresh) return null
  let shown: Object3D[] = []
  return {
    show: () => {
      shown = [...hidden].filter((o) => !o.visible)
      for (const o of shown) o.visible = true
      for (const c of changes) c.show()
      for (const sun of suns) sun.shadow.needsUpdate = true
    },
    hide: () => {
      for (const o of shown) o.visible = false
      for (const c of changes) c.hide()
    },
  }
}

/** For the tests. */
export const forget = (): void => warmed.clear()
