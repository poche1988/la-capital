import { StreetSolids, type Post } from './StreetSolids'
import { FlowerCalendar } from './FlowerCalendar'
import { TrimeshCollider, CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { useGLTF } from '@react-three/drei'
import { useFrame, useLoader } from '@react-three/fiber'
import { useRef, useEffect, useMemo } from 'react'
import {
  TextureLoader, SRGBColorSpace, type Texture,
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
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { shoreReflection } from './shoreReflection'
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
  grass: [0.016, '#739867', 'aerial_grass_rock', 5],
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
          ? makeTriplanarMaterial({ name: texture, tileSize, brightness: texture === 'aerial_grass_rock' ? 2.65 : 1.71 })
          : new MeshStandardMaterial()
    if (color) mat.color.set(color)
    return new Mesh(geo, mat)
  })
}

type Item = [number, number, number, number, number, number, number, string]
function populate(layout: Layout, scenes: Group[], far: number, canopy: Texture) {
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
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 0.53, roughness: 0.37 })
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.71, side: DoubleSide })
  const spray = new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.56, depthWrite: false })
  canopy.colorSpace = SRGBColorSpace
  const leaves = new MeshStandardMaterial({ map: canopy, alphaTest: .24, side: DoubleSide, roughness: .94 })
  leaves.color.setRGB(2.55, 2.66, 2.32)
  const plane = new PlaneGeometry()
  // Use only the leafy part of the CC0 canopy for low, asymmetric branch clusters.
  const branch = new PlaneGeometry()
  const uv=branch.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setY(i,.5+.5*uv.getY(i))
  const boulder = new DodecahedronGeometry(.5)
  const rock = makeTriplanarMaterial({name:'rough_concrete',tileSize:.85,brightness:1.55})
  for(const item of [branch,boulder,rock])owned.add(item)
  const footprint = new PlaneGeometry().rotateX(-Math.PI / 2)
  const shadeMap = glowTexture()
  const shade = new MeshBasicMaterial({ map: shadeMap, transparent: true, opacity: .62, depthWrite: false })
  owned.add(footprint)
  owned.add(shade)
  for (const resource of [stone, metal, paint, spray, leaves, plane]) owned.add(resource)
  const tasks: ((x: number, z: number) => void)[] = []
  const pivot = new Object3D()
  const tint = new Color()
  function batch(geo: BufferGeometry, material: Material, items: Item[], range = far * 1.2, min = 0, shadow = true) {
    if (!items.length) return
    const inst = new InstancedMesh(geo, material, items.length)
    inst.userData.shore = items === foliage || items === palms || items === bushes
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
    bushes: Item[] = [],
    rocks: Item[] = [],
    shrubs: Item[] = [],
    trunks: Item[] = [],
    foliage: Item[] = [],
    detail: Item[] = []
  const near = far * 0.39
  for (const [x, z, kind, r, a] of layout.tree) {
    shadows.push([x, .037, z, a, r * 1.94, 1, r * 1.94, '#1c2611'])
    if (kind === 2) {
      palms.push([x, 0, z, a, 1, 0.96 + 0.07 * Math.sin(a), 1, '#ffffff'])
      continue
    }
    const h = (kind ? r * 2.24 : r * 1.86) * (1+.16*Math.cos(3.1*a))
    const w = kind ? r * 0.7 : r
    trunks.push([x, 0, z, a, w * 0.31, h * 0.25, w * 0.31, '#ffffff'])
    // Low planting and weathered stones around the root zone, never on the walking surface.
    const patch = a*7.3
    for(let k=0;k<7;k++){
      const angle=patch+k*2.4
      const distance=r*(.34+.16*Math.sin(k*4.2+a))
      const u=x+Math.cos(angle)*distance,v=z+Math.sin(angle)*distance
      const size=Math.min(1.5,r*.6)*(.83+.15*Math.sin(a+2*k))
      const height=size*(.46+.18*Math.cos(3*a+k))
      if(k%3===0) {
        const b=.42+.16*Math.sin(a*5+k)
        rocks.push([u,.055,v,angle,b*1.25,b*.85,b,k===3?'#71675d':'#aea596'])
      } else {
        for(let j=0;j<3;j++)bushes.push([u,height*.46,v,angle+j*1.047,size,height,1,k===1?'#f8db85':'#cddf97'])
      }
    }
    // Keep the understory inside the already cleared planting radius.
    for(let k=0;k<3;k++){
      const angle=a+k*2.094
      const size=Math.min(.96,r*.38)
      shrubs.push([x+Math.sin(angle)*r*.39,.025,z+Math.cos(angle)*r*.39,angle,
        size*.53,size*(1.38+.4*Math.cos(a+k)),size*2.4,k===1?'#c8ba77':'#95b280'])
    }
    const green = kind ? '#c1decb' : a < .75 ? '#ff9650' : a < 2 ? '#fff4be' : a < 4 ? '#eaffdb' : '#cfebbb'
    for(let k=0;k<5;k++){
      const angle=a+k*2.4
      const offset=w*.36
      bushes.push([x+Math.sin(angle)*offset,h*(1.05+.2*Math.cos(k+a)),z+Math.cos(angle)*offset,
        angle,1.58*w,h*.63,1,green])
    }
    for (let i = 0; i < 3; i++) {
      const yaw = a + i * Math.PI / 3
      const height = h * (1.64 + .085 * Math.sin(a + i))
      const row: Item = [x, height * .49, z, yaw, 2.62 * w, height, 1, green]
      if (i === 1) detail.push(row)
      else foliage.push(row)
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
  batch(plane, leaves, foliage)
  batch(plane, leaves, detail, near)
  batch(branch,leaves,bushes,Math.min(85,near),0,false)
  batch(boulder,rock,rocks,Math.min(55,near))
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
      const mat = i ? obj.material : name === 'Tower' ? metal : name === 'Jets' ? spray : paint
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
  const layout = useMemo(() => JSON.parse(text as string) as Layout, [text])
  const posts = useMemo(()=>{
    const list = layout.tree.map(([x,z,kind,r]): Post=>[x,z,kind===2 ? .22 : Math.max(.14,r*.066),3.2])
    for(const name of ['Lamp','Tower']){
      const data=layout.models[name] ?? []
      for(let j=0;j<data.length;j+=4)list.push([data[j]!,data[j+1]!,name==='Lamp'?.14:.95,4])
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
  const canopy = useLoader(TextureLoader, root + 'canopy.png')
  const mirror = useRef<ReturnType<typeof shoreReflection> | null>(null)
  useFrame(({ gl, camera, scene, clock }) => mirror.current?.draw(gl, camera, scene, clock.elapsedTime))
  const container = useMemo(() => new Group(), [])
  useEffect(() => {
    const park = populate(
      layout,
      models.map((m) => m.scene),
      fogFar, canopy,
    )
    if (renderer === 'webgl' && shadows) mirror.current = shoreReflection(park.group)
    container.add(park.group)
    return () => {
      mirror.current?.dispose()
      mirror.current = null
      container.remove(park.group)
      park.dispose()
    }
  }, [layout, models, container, fogFar, canopy, renderer, shadows])
  return (
    <>
      <primitive object={container} />
      <FlowerCalendar />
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
