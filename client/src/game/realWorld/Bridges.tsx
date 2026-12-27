import { useRapier, type RapierCollider } from '@react-three/rapier'
import { memo, useEffect, useLayoutEffect, useState } from 'react'
import { BufferAttribute, BufferGeometry, Color, MeshLambertMaterial, MeshStandardMaterial, type Material } from 'three'
import { reliefAt } from '../../world/relief'
import { nightGlows } from '../timeOfDay'
import { BRIDGE_SECTORS, floorAt, floorHandles, parseBridges, setFloorProbe, type Part, type Shape } from './bridgeData'
import { levelDepth } from './levelDepth'
import { makeTriplanarMaterial } from './triplanar'
import type { ChunkData } from './types'

const level = <M extends Material>(m: M): M => {
  m.defines = { ...m.defines, RELIEF_LEVEL: '' }
  return m
}
const offset = <M extends Material>(m: M, units: number): M => {
  m.polygonOffset = true
  m.polygonOffsetFactor = m.polygonOffsetUnits = units
  m.side = 2
  return m
}
const lamp = level(new MeshStandardMaterial({ color: '#fff2d8', emissive: '#ffd08a', emissiveIntensity: 0.4, roughness: 0.4 }))
nightGlows.push({ target: lamp as unknown as Record<string, unknown>, prop: 'emissiveIntensity', base: 0.4, gain: 6 })
const concrete = makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 3.4, brightness: 1, normalStrength: 0.4, vertexColors: true, level: true })
concrete.color = new Color(2.05, 2.13, 2.94)
concrete.side = 2
/** The map's own surfaces, but at the height written in the vertices. */
const materials: Partial<Record<Part, Material>> = {
  asphalt: offset(makeTriplanarMaterial({ name: 'asphalt_02', tileSize: 4.4, brightness: 2.2, roughness: 0.76, normalStrength: 0.42, vertexColors: true, reflect: 0.22, level: true }), -3),
  paint: offset(level(new MeshLambertMaterial({ vertexColors: true })), -5),
  concrete,
  floor: offset(concrete.clone(), -2),
  metal: level(new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 })),
  lamp,
  earth: offset(makeTriplanarMaterial({ name: 'lawn', tileSize: 3.2, brightness: 2.7, normalStrength: 0.8, vertexColors: true, level: true }), -1),
}
materials.floor = offset(makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 2.5, brightness: 2, normalStrength: 0.5, vertexColors: true, level: true }), -2)
const SHADOWS = new Set<Part>(['concrete', 'metal', 'asphalt', 'floor', 'earth'])

function geometry({ positions, colors, index }: Shape): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(positions, 3))
  // Real colours, as the rest of the city writes them: linear values.
  const c = new Color()
  const linear = new Float32Array(colors.length)
  for (let i = 0; i < colors.length; i += 3) c.setRGB(colors[i]! / 255, colors[i + 1]! / 255, colors[i + 2]! / 255, 'srgb').toArray(linear, i)
  g.setAttribute('color', new BufferAttribute(linear, 3))
  g.setAttribute('aLift', new BufferAttribute(new Float32Array(positions.length / 3), 1))
  g.setIndex(new BufferAttribute(index, 1))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** Physics and game logic measure heights from the ground. */
function grounded(p: Float32Array): Float32Array {
  const out = p.slice()
  for (let i = 0; i < out.length; i += 3) out[i + 1]! -= reliefAt(p[i]!, p[i + 2]!)
  return out
}

const Sector = memo(function Sector({ id }: { id: string }) {
  const { world, rapier } = useRapier()
  const [drawn, setDrawn] = useState<(readonly [Part, BufferGeometry])[]>([])
  useEffect(() => {
    let alive = true
    const colliders: RapierCollider[] = []
    let made: (readonly [Part, BufferGeometry])[] = []
    void fetch(`${import.meta.env.BASE_URL}relief/bridges/${id}.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`bridges ${id}: ${r.status}`))))
      .then((buffer) => {
        if (!alive) return
        const [cx, cz] = id.split('_').map(Number) as [number, number]
        const parts = parseBridges(buffer, cx, cz)
        for (const part of ['asphalt', 'floor', 'earth', 'wall'] as const) {
          const { positions, index } = parts[part]
          if (!index.length) continue
          const c = world.createCollider(rapier.ColliderDesc.trimesh(grounded(positions), new Uint32Array(index)))
          colliders.push(c)
          if (part !== 'wall') floorHandles.add(c.handle)
        }
        made = Object.keys(materials).flatMap((k) => (parts[k as Part].index.length ? [[k as Part, geometry(parts[k as Part])] as const] : []))
        setDrawn(made)
      })
      .catch((e: unknown) => console.warn(e))
    return () => {
      alive = false
      for (const [, g] of made) g.dispose()
      for (const c of colliders) {
        floorHandles.delete(c.handle)
        world.removeCollider(c, false)
      }
    }
  }, [id, world, rapier])
  return drawn.map(([part, g]) => <mesh key={part} geometry={g} material={materials[part]!} customDepthMaterial={levelDepth} castShadow={SHADOWS.has(part)} receiveShadow />)
})

/** Bridges, ramps, loops and their banks in the loaded sectors: what is drawn, and what cars and people stand on. */
export function Bridges({ chunks }: { chunks: readonly ChunkData[] }) {
  const { world, rapier } = useRapier()
  useLayoutEffect(() => {
    // For the checks in tools/screens.
    if (import.meta.env.DEV) Object.assign((window as unknown as { __lc: object }).__lc, { world, floorAt })
    const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
    setFloorProbe((x, z, from) => {
      ray.origin.x = x
      ray.origin.y = from
      ray.origin.z = z
      const hit = world.castRay(ray, from + 1, true, undefined, undefined, undefined, undefined, (c) => floorHandles.has(c.handle))
      return hit ? from - hit.timeOfImpact : null
    })
    return () => setFloorProbe(null)
  }, [world, rapier])
  return chunks.filter((c) => BRIDGE_SECTORS.has(`${c.cx}_${c.cz}`)).map((c) => <Sector key={c.id} id={`${c.cx}_${c.cz}`} />)
}
