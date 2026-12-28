import { StreetSolids, type Post } from './StreetSolids'
import { FlowerCalendar } from './FlowerCalendar'
import { clubLayout, replaced } from './colosoGrounds'
import { TrimeshCollider, CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useGLTF } from '@react-three/drei'
import { useFrame, useLoader } from '@react-three/fiber'
import { useRef, useEffect, useMemo, useState } from 'react'
import { Forest } from './Forest'
import { planted } from '../social/gatherings'
import { parkForest } from './parkForest'
import { Lawn } from './Lawn'
import { lawnMask } from './lawnMask'
import {
  BoxGeometry, DodecahedronGeometry, BufferGeometry,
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
import { drapeGeometry } from './drape'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { shoreReflection } from './shoreReflection'
import { makeTriplanarMaterial } from './triplanar'
import { glowTexture, waterMaterial } from './water'
import { setLake } from './waterField'

const root = import.meta.env.BASE_URL + 'park/'
const urls = ['park', 'street_lamp_01', 'shrub_01'].map((name) => root + name + '.glb')
urls.forEach((url) => useGLTF.preload(url, false, true))
type Layout = {
  footprints: number[][]
  layers: Record<string, number[]>
  models: Record<string, number[]>
  tree: [number, number, number, number, number][]
}
const surfaces: Record<string, [number, string, string?, number?]> = {
  calendarLawn: [0.033, '#b4c49a', 'lawn', 3],
  apron: [0.038, '#bcd3f0', 'beige_wall_001', 6],
  parking: [0.039, '#b9b9bb', 'asphalt_02', 5],
  tiles: [0.078, '#dcccb7', 'rough_concrete', 2],
  water: [0.042, ''],
  shore: [0.079, '#bdb09d', 'rough_concrete'],
  grass: [0.016, '#c3cfae', 'lawn', 3.2],
  garden: [0.018, '#b9cc9c', 'lawn', 2.6],
  sand: [0.074, '#d5ad85', 'park_gravel', 4],
  field: [0.022, '#a9d095', 'lawn', 3],
  track: [0.075, '#bd6045', 'park_gravel'],
  lanes: [0.082, '#fff5e1'],
  infield: [0.023, '#c0cfa0', 'lawn', 3.2],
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
          ? makeTriplanarMaterial({ name: texture, tileSize, brightness: texture === 'lawn' ? 1.45 : 1.71 })
          : new MeshStandardMaterial()
    if (color) mat.color.set(color)
    return new Mesh(drapeGeometry(geo, 0, 0), mat)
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
  const glass = new MeshStandardMaterial({ color: '#365762', roughness: .13, metalness: .65, envMapIntensity: 1.45 })
  owned.add(glass)
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.71, side: DoubleSide })
  const spray = new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.56, depthWrite: false })
  const boulder = new DodecahedronGeometry(.5)
  const rock = makeTriplanarMaterial({name:'rough_concrete',tileSize:.85,brightness:1.55})
  for(const item of [boulder,rock])owned.add(item)
  const footprint = new PlaneGeometry().rotateX(-Math.PI / 2)
  const shadeMap = glowTexture()
  const shade = new MeshBasicMaterial({ map: shadeMap, transparent: true, opacity: .62, depthWrite: false })
  owned.add(footprint)
  owned.add(shade)
  for (const resource of [stone, paint, spray]) owned.add(resource)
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
  const shadows: Item[] = [],
    rocks: Item[] = [],
    shrubs: Item[] = []
  const near = far * 0.39
  for (const [x, z, kind, r, a] of layout.tree) {
    shadows.push([x, .037, z, a, r * 1.6, 1, r * 1.6, '#1c2611'])
    if (kind === 2) continue
    // Weathered stones around some root zones, never on the walking surface.
    for (let k = 0; k < 7; k += 3) {
      if (Math.sin(a * 11 + k) < .2) continue
      const angle = a * 7.3 + k * 2.4
      const distance = r * (.3 + .14 * Math.sin(k * 4.2 + a))
      const b = .3 + .14 * Math.sin(a * 5 + k)
      rocks.push([x + Math.cos(angle) * distance, .06, z + Math.sin(angle) * distance, angle, b * 1.4, b * .7, b, k === 3 ? '#71675d' : '#aea596'])
    }
  }
  for (const prop of ['Bench','Table','Lamp']) {
    const v = layout.models[prop] ?? []
    for (let j = 0; j < v.length; j += 4) {
      const size = prop === 'Lamp' ? 1.4 : prop === 'Bench' ? 3 : 3.8
      shadows.push([v[j]!, .084, v[j+1]!, v[j+2]!, size, 1, prop === 'Bench' ? 1.6 : size, '#261a14'])
    }
  }
  batch(footprint, shade, shadows, far * 1.15, 0, false)
  // Shared triangle edges are internal. Dress only the lake perimeter in separate coping stones.
  const water = layout.layers.water ?? []
  setLake(water)
  const edges = new Map<string,number[]>()
  for(let i=0;i<water.length;i+=6)for(let k=0;k<6;k+=2){
    const j=i+(k+2)%6
    const x=water[i+k]!,z=water[i+k+1]!,u=water[j]!,v=water[j+1]!
    const key=[x+','+z,u+','+v].sort().join('|')
    if(edges.has(key))edges.delete(key)
    else edges.set(key,[x,z,u,v])
  }
  const blocks:Item[]=[]
  for(const edge of edges.values()){
    const [x,z,u,v]=edge as [number,number,number,number]
    if(x < -2700 || x > -2400 || z<850 || z>1140)continue
    const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
    const n=Math.ceil(len/1.35)
    for(let k=0;k<n;k++){
      const f=(k+.5)/n
      blocks.push([x+dx*f,.089,z+dz*f,-Math.atan2(dz,dx),Math.max(.02,len/n-.018),.16,.31,k%3===0?'#ae9f89':'#bcac96'])
    }
  }
  const coping = new BoxGeometry()
  const limestone = makeTriplanarMaterial({name:'rough_concrete',tileSize:1.6,brightness:1.65})
  owned.add(coping)
  owned.add(limestone)
  batch(coping,limestone,blocks,far,0,false)
  batch(boulder,rock,rocks,Math.min(55,near))
  scenes.forEach((scene, i) =>
    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return
      const name = ['', 'Lamp', 'Hedge'][i] || obj.name
      const geo = obj.geometry
      // Trees and palms are drawn by the shared forest.
      if (name === 'Palm' || replaced(name)) return
      const values = layout.models[name]
      if (!values) {
        const finish = stone
        // The cafe GLB packs the blue-green panes and masonry into a single vertex-colour mesh.
        let shell = geo
        if (name.startsWith('Cafe') && geo.index && geo.attributes.color) {
          const colors = geo.attributes.color
          const wall: number[] = [], pane: number[] = []
          for (let j = 0; j < geo.index.count; j += 3) {
            const k = geo.index.getX(j)
            const dest = colors.getZ(k) > colors.getY(k) && colors.getY(k) > colors.getX(k) * 1.4 ? pane : wall
            dest.push(k, geo.index.getX(j+1), geo.index.getX(j+2))
          }
          shell = geo.clone().setIndex(wall)
          const panes = geo.clone().setIndex(pane)
          owned.add(shell)
          owned.add(panes)
          const windowMesh = new Mesh(panes, glass)
          windowMesh.userData.shore = true
          group.add(windowMesh)
        }
        const building = new Mesh(shell, finish)
        building.userData.shore = /Cafe|Terrace|Bridge/.test(name)
        building.receiveShadow = building.castShadow = true
        group.add(building)
        return
      }
      const items: Item[] = []
      for (let j = 0; j < values.length; j += 4) {
        const [x, z, yaw, s] = values.slice(j, j + 4) as [number, number, number, number]
        items.push([x, 0.05, z, yaw, s, s, s, '#ffffff'])
      }
      const mat = i ? obj.material : name === 'Jets' ? spray : paint
      batch(geo, mat, items, name === 'Rose' || name === 'Hedge' ? near : far * 1.2, 0, name !== 'Jets')
      if (name === 'Hedge') {
        const centered=geo.clone()
        centered.computeBoundingBox()
        const box=centered.boundingBox!
        centered.translate(-(box.max.x+box.min.x)/2,-box.min.y,-(box.max.z+box.min.z)/2)
        owned.add(centered)
        batch(centered,mat,shrubs,Math.min(70,near))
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
  const { fogFar, renderer, shadows } = useQualitySettings()
  const models = useGLTF(urls, false, true)
  const text = useLoader(FileLoader, root + 'layout.json')
  const layout = useMemo(() => clubLayout(JSON.parse(text as string) as Layout), [text])
  const posts = useMemo(()=>{
    const list = layout.tree.map(([x,z,kind,r]): Post=>[x,z,kind===2 ? .22 : Math.max(.14,r*.066),3.2])
    for(const name of ['Lamp']){
      const data=layout.models[name] ?? []
      for(let j=0;j<data.length;j+=4)list.push([data[j]!,data[j+1]!,0.14,4])
    }
    return list
  },[layout])
  const pillars = useMemo(()=>{
    const parts = (models[0]!.nodes.Colonnade as Mesh | undefined)?.geometry
    if(!parts?.index) return null
    const p = parts.getAttribute('position')
    const vertices = new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++) vertices.set([p.getX(i),p.getY(i),p.getZ(i)],i*3)
    return { vertices, indices:new Uint32Array(parts.index.array) }
  },[models])
  const forest = useMemo(() => parkForest(layout.tree), [layout])
  useEffect(() => {
    planted.park = posts
    planted.version++
    return () => void (planted.park = [])
  }, [posts])
  const lawn = useMemo(() => lawnMask(layout.layers), [layout])
  const [trees, setTrees] = useState<InstancedMesh[]>([])
  const mirror = useRef<ReturnType<typeof shoreReflection> | null>(null)
  useFrame(({ gl, camera, scene, clock }) => mirror.current?.draw(gl, camera, scene, clock.elapsedTime))
  const container = useMemo(() => new Group(), [])
  useEffect(() => {
    const park = populate(
      layout,
      models.map((m) => m.scene),
      fogFar,
    )
    if (renderer === 'webgl' && shadows) mirror.current = shoreReflection(park.group, trees)
    container.add(park.group)
    return () => {
      mirror.current?.dispose()
      mirror.current = null
      container.remove(park.group)
      park.dispose()
    }
  }, [layout, models, container, fogFar, renderer, shadows, trees])
  return (
    <>
      <primitive object={container} />
      <FlowerCalendar />
      <Forest trees={forest} onMeshes={setTrees} />
      <Lawn mask={lawn} />
      <StreetSolids posts={posts} />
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
        {pillars && <TrimeshCollider args={[pillars.vertices,pillars.indices]} />}
        {monumentColliders(layout)}
      </RigidBody>
    </>
  )
}
