import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, type Material } from 'three'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { COARSE_STEP, FINE_STEP, reliefStep } from '../../world/relief'
import type { ChunkData } from './types'
import { FlightCity } from './FlightCity'
import { useFlightAtlas } from './useFlightAtlas'
import { detailRevision, hasDetail, subscribeDetail } from './flightRange'
const idle = () => () => {}

const SECTOR = 250
/** Just under every street and lawn. */
const DEPTH = -0.05
/** Sectors around the centre with bare ground; the camera sees 600 m. */
const REACH = 5

/** A sector of ground whose cells split like those of the relief. */
export function floorGeometry(step: number): BufferGeometry {
  const n = SECTOR / step
  const position = new Float32Array((n + 1) ** 2 * 3)
  const normal = new Float32Array(position.length)
  for (let j = 0, k = 0; j <= n; j++)
    for (let i = 0; i <= n; i++, k += 3) {
      position.set([i * step, 0, j * step], k)
      normal[k + 1] = 1
    }
  const index = new Uint16Array(n * n * 6)
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 6) {
      const a = j * (n + 1) + i
      index.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], k)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setIndex(new BufferAttribute(index, 1))
  return g
}

/** Bare ground under and around the loaded sectors: worn paving and earth wherever nothing else is laid. */
export function CityFloor({ chunks, material }: { chunks: readonly ChunkData[]; material: Material }) {
  const atlas = useFlightAtlas()
  const revision = useSyncExternalStore(atlas ? subscribeDetail : idle, detailRevision)
  const detailed = useMemo(() => {
    if (!atlas) return chunks
    if (!revision) return []
    return chunks.filter(c => hasDetail(c.id))
  }, [chunks, atlas, revision])
  const geometries = useMemo(() => ({ fine: floorGeometry(FINE_STEP), coarse: floorGeometry(COARSE_STEP) }), [])
  useDisposeOnUnmount(geometries, (g) => [g.fine, g.coarse].forEach((x) => x.dispose()))
  const fine = useRef<InstancedMesh>(null)
  const coarse = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!fine.current || !coarse.current) return
    fine.current.count = coarse.current.count = 0
    if (!chunks.length) return
    const xs = chunks.map((c) => c.cx)
    const zs = chunks.map((c) => c.cz)
    const [mx, mz] = [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...zs) + Math.max(...zs)) / 2)]
    const at = new Matrix4()
    for (let i = -REACH; i <= REACH; i++)
      for (let j = -REACH; j <= REACH; j++) {
        if (atlas && !detailed.some(c => c.cx === mx+i && c.cz === mz+j)) continue
        const mesh = reliefStep(mx + i, mz + j) === FINE_STEP ? fine.current : coarse.current
        mesh.setMatrixAt(mesh.count++, at.makeTranslation((mx + i) * SECTOR, DEPTH, (mz + j) * SECTOR))
      }
    for (const mesh of [fine.current, coarse.current]) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [chunks, atlas, detailed])
  const most = (REACH * 2 + 1) ** 2
  return (
    <>
      {atlas && <FlightCity atlas={atlas} chunks={detailed} />}
      <instancedMesh ref={fine} args={[geometries.fine, material, most]} renderOrder={-1000} receiveShadow />
      <instancedMesh ref={coarse} args={[geometries.coarse, material, most]} renderOrder={-1000} receiveShadow />
    </>
  )
}
