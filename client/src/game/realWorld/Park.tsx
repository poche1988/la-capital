import { FlowerCalendar } from './FlowerCalendar'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useGLTF } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  FileLoader,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  type Material,
} from 'three'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { leafMap } from './leaves'
import { makeTriplanarMaterial } from './triplanar'
import { glowTexture, waterMaterial } from './water'

const root = import.meta.env.BASE_URL + 'park/'
const urls = ['park', 'tree_small_02', 'street_lamp_01', 'shrub_01'].map((name) => root + name + '.glb')
urls.forEach((url) => useGLTF.preload(url, false, true))
type Layout = {
  footprints: number[][]
  layers: Record<string, number[]>
  models: Record<string, number[]>
  tree: [number, number, number, number, number][]
}
const surfaces: Record<string, [number, string, string?, number?]> = {
  calendarLawn: [0.033, '#77984c', 'aerial_grass_rock', 4],
  apron: [0.038, '#c6c2b9', 'rough_concrete', 4],
  tiles: [0.078, '#dcccb7', 'rough_concrete', 2],
  water: [0.042, ''],
  shore: [0.079, '#bdb09d', 'rough_concrete'],
  grass: [0.016, '#789d59', 'aerial_grass_rock', 5],
  garden: [0.018, '#71934e', 'aerial_grass_rock', 3],
  sand: [0.074, '#d5ad85', 'park_gravel', 4],
  field: [0.022, '#679955', 'aerial_grass_rock', 4],
  track: [0.075, '#bd6045', 'park_gravel'],
  lanes: [0.082, '#fff5e1'],
  infield: [0.023, '#709c52', 'aerial_grass_rock', 4],
  paths: [0.073, '#e9d1ac', 'park_gravel'],
  walk: [0.029, '#dacdbd', 'rough_concrete'],
  fence: [0.081, '#faf5db'],
}

function terrain(layout: Layout) {
  return Object.entries(layout.layers).map(([name, coords]) => {
    const [height, color, texture, tileSize = 2] = surfaces[name]!
    const geo = new BufferGeometry()
    const xyz = []
    for (let i = 0; i < coords.length; i += 6) {
      const [x, z, u, v, a, b] = coords.slice(i, i + 6) as [number, number, number, number, number, number]
      xyz.push(x, height, z)
      if ((u - x) * (b - z) > (v - z) * (a - x)) xyz.push(a, height, b, u, height, v)
      else xyz.push(u, height, v, a, height, b)
    }
    geo.setAttribute('position', new Float32BufferAttribute(xyz, 3))
    geo.computeVertexNormals()
    const mat =
      name === 'water'
        ? waterMaterial(true)
        : texture
          ? makeTriplanarMaterial({ name: texture, tileSize, brightness: texture === 'aerial_grass_rock' ? 4.8 : 2.1 })
          : new MeshStandardMaterial()
    if (color) mat.color.set(color)
    return new Mesh(geo, mat)
  })
}

type Item = [number, number, number, number, number, number, number, string]
function populate(layout: Layout, scenes: Group[], far: number) {
  const group = new Group()
  const owned = new Set<Material | BufferGeometry>()
  const terrainMeshes = terrain(layout)
  for (const mesh of terrainMeshes) {
    mesh.receiveShadow = true
    group.add(mesh)
    owned.add(mesh.geometry)
    if (mesh.material !== waterMaterial(true)) owned.add(mesh.material)
  }
  const stone = makeTriplanarMaterial({ name: 'rough_concrete', tileSize: 3, brightness: 1.86, vertexColors: true })
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 0.53, roughness: 0.37 })
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.71, side: DoubleSide })
  const spray = new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.56, depthWrite: false })
  const leaves = new MeshStandardMaterial({ map: leafMap, alphaTest: 0.38, side: DoubleSide, roughness: 0.89 })
  const plane = new PlaneGeometry()
  const footprint = new PlaneGeometry().rotateX(-Math.PI / 2)
  const shadeMap = glowTexture()
  const shade = new MeshBasicMaterial({ map: shadeMap, transparent: true, opacity: .36, depthWrite: false })
  owned.add(footprint)
  owned.add(shade)
  for (const resource of [stone, metal, paint, spray, leaves, plane]) owned.add(resource)
  const tasks: ((x: number, z: number) => void)[] = []
  const pivot = new Object3D()
  const tint = new Color()
  function batch(geo: BufferGeometry, material: Material, items: Item[], range = far * 1.2, min = 0, shadow = true) {
    if (!items.length) return
    const inst = new InstancedMesh(geo, material, items.length)
    inst.castShadow = shadow
    inst.receiveShadow = true
    group.add(inst)
    tasks.push((x, z) => {
      let count = 0
      for (const [px, py, pz, yaw, sx, sy, sz, c] of items) {
        const d = (px - x) ** 2 + (pz - z) ** 2
        if (d > range ** 2 || d < min ** 2) continue
        pivot.position.set(px, py, pz)
        pivot.rotation.y = yaw
        pivot.scale.set(sx, sy, sz)
        pivot.updateMatrix()
        inst.setMatrixAt(count, pivot.matrix)
        inst.setColorAt(count++, tint.set(c))
      }
      inst.visible = count > 0
      inst.count = count
      inst.instanceMatrix.needsUpdate = true
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true
      if (count) inst.computeBoundingSphere()
    })
  }
  const palms: Item[] = [],
    shadows: Item[] = [],
    trunks: Item[] = [],
    foliage: Item[] = [],
    detail: Item[] = [],
    distant: Item[] = []
  const near = far * 0.39
  for (const [x, z, kind, r, a] of layout.tree) {
    shadows.push([x, .025, z, a, r * 1.94, 1, r * 1.94, '#1c2611'])
    if (kind === 2) {
      palms.push([x, 0, z, a, 1, 0.96 + 0.07 * Math.sin(a), 1, '#ffffff'])
      continue
    }
    const h = kind ? r * 1.85 : r * 1.32
    const w = kind ? r * 0.7 : r
    trunks.push([x, 0, z, a, w * 0.31, h * 0.25, w * 0.31, '#ffffff'])
    const green = kind ? '#395e38' : a < 2 ? '#91a442' : a < 4 ? '#68833a' : '#567537'
    for (let i = 0; i < 5; i++) {
      const yaw = a + (i * Math.PI) / 5
      const row: Item = [x, h, z, yaw, 1.94 * w, h * 1.28, 1, green]
      if (i === 0 || i === 2) foliage.push(row)
      else {
        // Layer smaller, offset branch clusters inside the validated crown.
        const offset = w * .34
        detail.push([x + Math.cos(yaw) * offset, h * (.91 + .11 * Math.sin(i + a)),
          z - Math.sin(yaw) * offset, yaw, 1.22 * w, h * .94, 1, green])
      }
      if (i < 2) distant.push([x, h * 0.4, z, a + (i * Math.PI) / 2, 0.28, h * 0.8, 1, '#524234'])
    }
  }
  batch(footprint, shade, shadows, far * 1.15, 0, false)
  batch(plane, leaves, foliage)
  batch(plane, leaves, detail, near)
  batch(plane, paint, distant, far * 1.2, near, false)
  scenes.forEach((scene, i) =>
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return
      const name = ['', 'Trunk', 'Lamp', 'Hedge'][i] || obj.name
      const geo = obj.geometry
      if (name === 'Trunk') {
        batch(geo, obj.material, trunks, near)
        return
      }
      if (name === 'Palm') {
        batch(geo, paint, palms)
        return
      }
      const values = layout.models[name]
      if (!values) {
        const finish = name.startsWith('Arena') || name.startsWith('Natatorium') ? paint : stone
        const building = new Mesh(geo, finish)
        building.receiveShadow = building.castShadow = true
        group.add(building)
        return
      }
      const items: Item[] = []
      for (let j = 0; j < values.length; j += 4) {
        const [x, z, yaw, s] = values.slice(j, j + 4) as [number, number, number, number]
        items.push([x, 0.05, z, yaw, s, s, s, '#ffffff'])
      }
      const mat = i ? obj.material : name === 'Tower' ? metal : name === 'Jets' ? spray : paint
      batch(geo, mat, items, name === 'Rose' || name === 'Hedge' ? near : far * 1.2, 0, name !== 'Jets')
      if (name === 'Hedge') {
        const beds = layout.models.Rose!
        const base: Item[] = []
        for (let j = 0; j < beds.length; j += 4) base.push([beds[j]!, 0, beds[j + 1]!, beds[j + 2]!, 0.72, 1.5, 2, '#9ca684'])
        batch(geo, mat, base, near)
      }
    }),
  )
  let x = Infinity,
    z = Infinity
  function update() {
    const p = playerRig.position
    if (Math.hypot(x - p.x, z - p.z) < 9) return
    x = p.x
    z = p.z
    for (const task of tasks) task(x, z)
  }
  update()
  const timer = window.setInterval(update, 300)
  return {
    group,
    dispose() {
      clearInterval(timer)
      for (const child of group.children) if (child instanceof InstancedMesh) child.dispose()
      shadeMap.dispose()
      for (const resource of owned) resource.dispose()
    },
  }
}

/** Solid bases for the surveyed monuments: pedestals as boxes, the bandstand platform as a cylinder. */
const MONUMENT_BOXES: Record<string, [number, number, number]> = { Monument: [1.8, 2.2, 1.8], Bust: [0.35, 1.1, 0.35] }

function monumentColliders(layout: Layout) {
  const out = []
  for (const [name, half] of Object.entries(MONUMENT_BOXES)) {
    const v = layout.models[name] ?? []
    for (let j = 0; j < v.length; j += 4)
      out.push(<CuboidCollider key={name + j} position={[v[j]!, half[1], v[j + 1]!]} rotation={[0, v[j + 2]!, 0]} args={half} />)
  }
  const b = layout.models.Bandstand ?? []
  for (let j = 0; j < b.length; j += 4) out.push(<CylinderCollider key={'Bandstand' + j} position={[b[j]!, 0.56, b[j + 1]!]} args={[0.56, 5.3]} />)
  return out
}

export function Park() {
  const { fogFar } = useQualitySettings()
  const models = useGLTF(urls, false, true)
  const text = useLoader(FileLoader, root + 'layout.json')
  const layout = useMemo(() => JSON.parse(text as string) as Layout, [text])
  const container = useMemo(() => new Group(), [])
  useEffect(() => {
    const park = populate(
      layout,
      models.map((m) => m.scene),
      fogFar,
    )
    container.add(park.group)
    return () => {
      container.remove(park.group)
      park.dispose()
    }
  }, [layout, models, container, fogFar])
  return (
    <>
      <primitive object={container} />
      <FlowerCalendar />
      <RigidBody type="fixed" colliders={false}>
        {layout.footprints?.flatMap((ring, k) =>
          Array.from({ length: ring.length / 2 - 1 }, (_, i) => {
            const x = ring[i * 2]!,
              z = ring[i * 2 + 1]!,
              dx = ring[i * 2 + 2]! - x,
              dz = ring[i * 2 + 3]! - z
            return (
              <CuboidCollider
                key={k + '-' + i}
                position={[x + dx / 2, 1.55, z + dz / 2]}
                rotation={[0, -Math.atan2(dz, dx), 0]}
                args={[Math.hypot(dx, dz) / 2, 1.55, 0.09]}
              />
            )
          }),
        )}
        {monumentColliders(layout)}
      </RigidBody>
    </>
  )
}
