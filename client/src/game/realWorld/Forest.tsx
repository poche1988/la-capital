import { useGLTF } from '@react-three/drei'
import { useFrame, useLoader } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import {
  Color, DoubleSide, InstancedMesh, Mesh, MeshLambertMaterial, MeshStandardMaterial, Object3D, PlaneGeometry,
  RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useQualityStore, type QualityLevel } from '../quality/quality'
import { nightUniform, timeUniform } from '../timeOfDay'
import { BASE_HEIGHT, lodFor, SPECIES, type ForestTree, type LodRanges } from './forestLod'

const base = import.meta.env.BASE_URL
const GLB = base + 'park/forest.glb'
const TEXTURES = [base + 'park/foliage.png', base + 'park/impostors.png', base + 'textures/bark_diff.jpg']
useGLTF.preload(GLB, false, true)

const RANGES: Readonly<Record<QualityLevel, LodRanges>> = {
  low: { near: 18, mid: 60, far: 220 },
  medium: { near: 28, mid: 85, far: 360 },
  high: { near: 48, mid: 130, far: 480 },
  ultra: { near: 48, mid: 130, far: 480 },
}

const COUNT = Object.keys(SPECIES).length
const IMPOSTOR_SPECIES = COUNT - 1
const IMPOSTOR_SIZE = 11

/**
 * Leaf cards carry normals pointing out of the crown, so the back face must keep them. Also: sun showing through the
 * leaves, a light sway, and alpha that does not thin out in the smaller mipmaps.
 */
function patchFoliage(material: MeshStandardMaterial | MeshLambertMaterial, sway: boolean, translucency: number) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform
    shader.uniforms.uNight = nightUniform
    if (sway)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
          float lift = smoothstep(2.0, 9.0, position.y);
          transformed.x += (sin(uTime * 1.25 + phase + position.z * .6) * .07 + sin(uTime * 4.1 + position.y * 3.0) * .012) * lift;
          transformed.z += cos(uTime * .97 + phase + position.x * .6) * .06 * lift;
          #endif`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        #ifdef DOUBLE_SIDED
        normal *= faceDirection;
        #endif`)
      .replace('#include <alphatest_fragment>', `
        #ifdef USE_MAP
        vec2 texel = vMapUv * 1024.0;
        float footprint = max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)));
        diffuseColor.a *= 1.0 + max(0.0, .5 * log2(footprint)) * .22;
        #endif
        #include <alphatest_fragment>
        // Branches right in front of the lens fade through screen-door dithering.
        if (smoothstep(1.2, 2.8, 1.0 / gl_FragCoord.w) < fract(dot(floor(gl_FragCoord.xy), vec2(.75487766, .56984029)))) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * ${translucency.toFixed(3)} * (1.0 - uNight);`)
  }
  material.customProgramCacheKey = () => `foliage-${sway}-${translucency}`
}

function makeMaterials(foliage: Texture, impostors: Texture, bark: Texture) {
  for (const t of [foliage, impostors, bark]) {
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 8
  }
  // The GLB's UVs use glTF's top-left origin.
  foliage.flipY = false
  bark.flipY = false
  bark.wrapS = bark.wrapT = RepeatWrapping
  const wood = new MeshStandardMaterial({ map: bark, color: new Color(1.7, 1.6, 1.5), vertexColors: true, roughness: 0.95 })
  const leaves = new MeshStandardMaterial({ map: foliage, color: new Color(1.35, 1.4, 1.2), vertexColors: true, alphaTest: 0.45, side: DoubleSide, roughness: 0.82, envMapIntensity: 0.7 })
  patchFoliage(leaves, true, 0.14)
  const impostor = new MeshLambertMaterial({ map: impostors, color: new Color(1.3, 1.34, 1.2), alphaTest: 0.45, side: DoubleSide })
  patchFoliage(impostor, false, 0.1)
  return { wood, leaves, impostor }
}

/** Two crossed upright quads showing the baked side view of one species. */
function impostorGeometry(species: number): BufferGeometry {
  const quads = [0, Math.PI / 2].map((angle) => {
    const g = new PlaneGeometry(IMPOSTOR_SIZE, IMPOSTOR_SIZE).translate(0, IMPOSTOR_SIZE / 2, 0).rotateY(angle)
    const uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, (species + uv.getX(i)) / IMPOSTOR_SPECIES)
    const n = g.getAttribute('normal')
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0)
    return g
  })
  const merged = mergeGeometries(quads)!
  quads.forEach((q) => q.dispose())
  return merged
}

/** Instanced trees with three levels of detail, rebucketed around the camera without touching React state. */
type Props = { trees: readonly ForestTree[]; onMeshes?: (meshes: InstancedMesh[]) => void }

export function Forest(props: Props) {
  return (
    <Suspense fallback={null}>
      <Stand {...props} />
    </Suspense>
  )
}

function Stand({ trees, onMeshes }: Props) {
  const level = useQualityStore((s) => s.level)
  const gltf = useGLTF(GLB, false, true)
  const [foliage, impostors, bark] = useLoader(TextureLoader, TEXTURES) as [Texture, Texture, Texture]
  const materials = useMemo(() => makeMaterials(foliage, impostors, bark), [foliage, impostors, bark])
  // The shadow map only reaches 42 m; on lighter presets the baked ground shade stands in for the second ring.
  const farShadows = level === 'high' || level === 'ultra'
  const built = useMemo(() => {
    const counts = new Array<number>(COUNT).fill(0)
    for (const t of trees) counts[t.species]!++
    const meshes: InstancedMesh[] = []
    const owned: BufferGeometry[] = []
    const make = (geometry: BufferGeometry, material: MeshStandardMaterial | MeshLambertMaterial, count: number, shadow: boolean) => {
      const mesh = new InstancedMesh(geometry, material, count)
      mesh.count = 0
      mesh.visible = false
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      meshes.push(mesh)
      return mesh
    }
    const lods = counts.map((count, s) => {
      if (!count) return null
      const parts = [0, 1].map((lod) =>
        (['Bark', 'Leaf'] as const).map((part) => {
          const source = gltf.nodes[`T${s}L${lod}${part}`] as Mesh
          return make(source.geometry, part === 'Bark' ? materials.wood : materials.leaves, count, lod === 0 || farShadows)
        }),
      )
      if (s === SPECIES.bush) return parts
      const card = impostorGeometry(s)
      owned.push(card)
      return [...parts, [make(card, materials.impostor, count, false)]]
    })
    return { meshes, lods, owned }
  }, [trees, gltf, materials, farShadows])
  useEffect(() => () => {
    for (const mesh of built.meshes) mesh.dispose()
    for (const g of built.owned) g.dispose()
  }, [built])
  useEffect(() => onMeshes?.(built.meshes), [built, onMeshes])

  const last = useRef({ x: Infinity, z: Infinity, built: null as unknown, level: '' })
  useFrame(({ camera }) => {
    const { x, z } = camera.position
    const seen = last.current
    if (seen.built === built && seen.level === level && Math.hypot(x - seen.x, z - seen.z) < 3) return
    last.current = { x, z, built, level }
    const pivot = new Object3D()
    for (const mesh of built.meshes) mesh.count = 0
    const ranges = RANGES[level]
    for (const t of trees) {
      const lod = lodFor((t.x - x) ** 2 + (t.z - z) ** 2, t.species, ranges)
      if (lod < 0) continue
      const parts = built.lods[t.species]?.[lod]
      if (!parts) continue
      const scale = t.height / BASE_HEIGHT[t.species]!
      pivot.position.set(t.x, 0, t.z)
      pivot.rotation.y = t.yaw
      // A little per-tree stretch so copies of one model do not read as copies.
      const wide = scale * (0.9 + 0.2 * Math.abs(Math.sin(t.yaw * 7.3)))
      pivot.scale.set(wide, scale, wide)
      pivot.updateMatrix()
      for (const mesh of parts) mesh.setMatrixAt(mesh.count++, pivot.matrix)
    }
    for (const mesh of built.meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  })

  return (
    <>
      {built.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  )
}
