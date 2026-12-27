import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, MeshLambertMaterial, Object3D } from 'three'
import { useQualityStore, type QualityLevel } from '../quality/quality'
import { timeUniform } from '../timeOfDay'
import { reliefAt } from '../../world/relief'
import { createRng } from '../world/rng'
import { loadedChunks } from './chunkStore'
import { offStreet, type Mask } from './lawnMask'
import { applyRules, cleared } from './landmarkRules'
import type { ChunkData, ChunkRoad } from './types'

/** Reach of the field, spacing of its clumps, and how far the detailed clumps go, per preset. */
const FIELD: Readonly<Record<QualityLevel, { radius: number; step: number; detail: number }>> = {
  low: { radius: 0, step: 1, detail: 0 },
  medium: { radius: 60, step: 0.64, detail: 16 },
  high: { radius: 90, step: 0.54, detail: 22 },
  ultra: { radius: 90, step: 0.54, detail: 22 },
}
/** Past the detailed ring clumps thin out with this power of the distance and widen to keep the cover. */
const THINNING = 1.55

/** One clump: bent, tapering blades fanned around a point. */
function clumpGeometry(blades: number, seed: number, simple = false): BufferGeometry {
  const rng = createRng(seed)
  const position: number[] = [], normal: number[] = [], color: number[] = []
  const base = new Color('#2f4a17'), tip = new Color('#8fae4a')
  const mix = new Color()
  for (let b = 0; b < blades; b++) {
    const a = rng() * Math.PI * 2
    const r = Math.sqrt(rng()) * 0.3
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    const lean = a + (rng() - 0.5) * 1.4
    const height = 0.09 + rng() * 0.13
    const width = (0.008 + rng() * 0.008) * (simple ? 1.9 : 1)
    const side = [Math.cos(lean + Math.PI / 2) * width, Math.sin(lean + Math.PI / 2) * width] as const
    const reach = height * (0.25 + rng() * 0.6)
    const mid = [x + Math.cos(lean) * reach * 0.35, height * 0.68, z + Math.sin(lean) * reach * 0.35] as const
    const end = [x + Math.cos(lean) * reach, height, z + Math.sin(lean) * reach] as const
    const points: [number, number, number, number][] = simple ? [
      [x - side[0], 0, z - side[1], 0.25], [x + side[0], 0, z + side[1], 0.25], [end[0], end[1], end[2], 1],
    ] : [
      [x - side[0], 0, z - side[1], 0], [x + side[0], 0, z + side[1], 0], [mid[0] + side[0] * 0.7, mid[1], mid[2] + side[1] * 0.7, 0.65],
      [x - side[0], 0, z - side[1], 0], [mid[0] + side[0] * 0.7, mid[1], mid[2] + side[1] * 0.7, 0.65], [mid[0] - side[0] * 0.7, mid[1], mid[2] - side[1] * 0.7, 0.65],
      [mid[0] - side[0] * 0.7, mid[1], mid[2] - side[1] * 0.7, 0.65], [mid[0] + side[0] * 0.7, mid[1], mid[2] + side[1] * 0.7, 0.65], [end[0], end[1], end[2], 1],
    ]
    for (const [px, py, pz, t] of points) {
      position.push(px, py, pz)
      // Upward normals light the blades like the ground under them, so they blend into it.
      normal.push(0, 1, 0)
      mix.copy(base).lerp(tip, t)
      color.push(mix.r, mix.g, mix.b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new Float32BufferAttribute(color, 3))
  return g
}

/** A few small five-petalled heads on short stems, for clover and daisy patches. */
function flowerGeometry(): BufferGeometry {
  const rng = createRng(31)
  const position: number[] = [], normal: number[] = []
  for (let f = 0; f < 5; f++) {
    const x = (rng() - 0.5) * 0.55, z = (rng() - 0.5) * 0.55, y = 0.11 + rng() * 0.07
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2, b = a + 0.95
      position.push(x, y, z, x + Math.cos(b) * 0.032, y + 0.008, z + Math.sin(b) * 0.032, x + Math.cos(a) * 0.032, y + 0.008, z + Math.sin(a) * 0.032)
      for (let k = 0; k < 3; k++) normal.push(0, 1, 0)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  return g
}

function swayMaterial(radius: { value: number }, vertexColors: boolean): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors, side: DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform
    shader.uniforms.uRadius = radius
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uRadius;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 root = instanceMatrix[3].xyz;
        transformed.y *= 1.0 - smoothstep(uRadius * .7, uRadius, distance(root.xz, cameraPosition.xz));
        float gust = sin(uTime * 1.7 + root.x * .55 + root.z * .41) + .5 * sin(uTime * 3.3 + root.x * 1.7);
        transformed.x += gust * transformed.y * transformed.y * .9;
        #endif`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      #ifdef DOUBLE_SIDED
      normal *= faceDirection;
      #endif`)
  }
  m.customProgramCacheKey = () => 'lawn-' + vertexColors
  return m
}

const TINTS = ['#ffffff', '#e6f0c8', '#d5e8b8', '#f4eeb4', '#cfdca8'].map((c) => new Color(c))
const PETALS = ['#f4f1e2', '#f2cf3f', '#f4f1e2', '#b99ad6'].map((c) => new Color(c))

/** Cell hash in [0,1): the same clump always appears at the same place. */
function hash(x: number, z: number, salt: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453
  return s - Math.floor(s)
}

/** Roads per loaded chunk, with the park's surveyed widths applied once. */
const roadCache = new WeakMap<ChunkData, readonly ChunkRoad[]>()
function roadsAt(x: number, z: number): readonly ChunkRoad[] | null {
  const chunk = loadedChunks.get(Math.floor(x / 250) + '_' + Math.floor(z / 250))
  if (!chunk) return null
  let roads = roadCache.get(chunk)
  if (!roads) roadCache.set(chunk, (roads = applyRules(chunk).roads))
  return roads
}

/** Grass blades and small flowers on the lawn around the camera. Rebuilt as it moves; no React state involved. */
export function Lawn({ mask }: { mask: Mask }) {
  const level = useQualityStore((s) => s.level)
  const { radius, step, detail } = FIELD[level]
  const field = useMemo(() => {
    if (!radius) return null
    const reach = { value: radius }
    const cover = (r: number) => Math.ceil((Math.PI * r * r) / (step * step))
    // Integral of the thinning density outside the detailed ring.
    const outer = Math.ceil((2 * Math.PI * detail ** THINNING * (radius ** (2 - THINNING) - detail ** (2 - THINNING))) / (2 - THINNING) / (step * step))
    const make = (geometry: BufferGeometry, material: MeshLambertMaterial, count: number) => {
      const mesh = new InstancedMesh(geometry, material, count)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      return mesh
    }
    const blades = swayMaterial(reach, true)
    return {
      near: make(clumpGeometry(9, 5), blades, Math.ceil(cover(detail) * 1.1)),
      far: make(clumpGeometry(9, 8, true), blades, Math.ceil(outer * 1.1)),
      flowers: make(flowerGeometry(), swayMaterial(reach, false), 900),
      grown: new Map<number, boolean>(),
    }
  }, [radius, step, detail])
  useEffect(() => () => {
    for (const mesh of field ? [field.near, field.far, field.flowers] : []) {
      mesh.geometry.dispose()
      ;(mesh.material as MeshLambertMaterial).dispose()
      mesh.dispose()
    }
  }, [field])

  const seen = useRef({ x: Infinity, z: Infinity, at: 0, waiting: false, field: null as unknown, mask: null as unknown })
  const pivot = useMemo(() => new Object3D(), [])
  useFrame(({ camera, clock }) => {
    if (!field) return
    const { x: cx, z: cz } = camera.position
    const cy = camera.position.y - reliefAt(cx, cz)
    const last = seen.current
    const same = last.field === field && last.mask === mask
    // Refresh on movement, or while the streets of a sector in reach had not arrived yet.
    if (same && Math.hypot(cx - last.x, cz - last.z) < 4 && !(last.waiting && clock.elapsedTime - last.at > 1)) return
    const { near, far, flowers, grown } = field
    if (last.mask !== mask || grown.size > 120000) grown.clear()
    let waiting = false
    near.count = far.count = flowers.count = 0
    const reach = cy > 40 ? 0 : radius // From high above the blades are smaller than a pixel.
    for (let i = Math.floor((cx - reach) / step); reach && i <= Math.ceil((cx + reach) / step); i++)
      for (let j = Math.floor((cz - reach) / step); j <= Math.ceil((cz + reach) / step); j++) {
        const d2 = ((i + 0.5) * step - cx) ** 2 + ((j + 0.5) * step - cz) ** 2
        if (d2 > reach * reach) continue
        const d = Math.sqrt(d2)
        const keep = d < detail ? 1 : (detail / d) ** THINNING
        if (keep < 1 && hash(i, j, 8) > keep) continue
        const x = (i + hash(i, j, 1)) * step
        const z = (j + hash(i, j, 2)) * step
        const key = (i + 40000) * 80000 + j + 40000
        let grows = grown.get(key)
        if (grows === undefined) {
          const roads = roadsAt(x, z)
          if (!roads) {
            waiting = true
            continue
          }
          grows = mask.has(x, z) && offStreet(roads, x, z) && !cleared(x, z)
          grown.set(key, grows)
        }
        const mesh = d < detail ? near : far
        if (!grows || mesh.count >= mesh.instanceMatrix.count) continue
        // Patches of longer and shorter growth.
        const patch = Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2) * Math.sin(z * 0.19 + 1.3)
        const size = 0.75 + 0.5 * hash(i, j, 3) + 0.45 * Math.max(0, patch)
        const spread = 1.15 * Math.min(2.6, 1 / Math.sqrt(keep))
        pivot.position.set(x, 0.015, z)
        pivot.rotation.y = hash(i, j, 4) * Math.PI * 2
        pivot.scale.set(spread, size, spread)
        pivot.updateMatrix()
        mesh.setMatrixAt(mesh.count, pivot.matrix)
        mesh.setColorAt(mesh.count++, TINTS[Math.floor(hash(i, j, 5) * TINTS.length)]!)
        if (patch < -0.35 && hash(i, j, 6) < 0.2 && flowers.count < flowers.instanceMatrix.count) {
          pivot.scale.setScalar(1)
          pivot.updateMatrix()
          flowers.setMatrixAt(flowers.count, pivot.matrix)
          // One colour per patch.
          flowers.setColorAt(flowers.count++, PETALS[Math.floor(hash(Math.floor(x / 9), Math.floor(z / 9), 7) * PETALS.length)]!)
        }
      }
    seen.current = { x: cx, z: cz, at: clock.elapsedTime, waiting, field, mask }
    for (const mesh of [near, far, flowers]) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  })

  if (!field) return null
  return (
    <>
      <primitive object={field.near} />
      <primitive object={field.far} />
      <primitive object={field.flowers} />
    </>
  )
}
