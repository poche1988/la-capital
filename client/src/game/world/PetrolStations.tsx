import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MeshStandardMaterial } from 'three'
import { playerRig } from '../player/rig'
import { StreetSolids, type Post } from '../realWorld/StreetSolids'
import { nightGlows } from '../timeOfDay'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { middle, PETROL_STATIONS, type PetrolStation } from './fuel'
import { boards, Maker, sides, type Paint } from './kit'

const SHOWN = 330
/** Underside of the canopy and height of its edge. */
const UNDER = 5
const EDGE = 0.95

interface Look {
  readonly name: string
  /** Edge of the canopy, the line along its foot, the lettering, and the accent of pumps and totem. */
  readonly edge: string
  readonly line: string
  readonly ink: string
  readonly accent: string
  readonly shop: string
}
/** The colours each company paints its stations with here. Plain lettering: no logos. */
const LOOKS: Readonly<Record<string, Look>> = {
  YPF: { name: 'YPF', edge: '#0a4a9e', line: '#e9eef3', ink: '#ffffff', accent: '#0a4a9e', shop: 'FULL' },
  SHELL: { name: 'Shell', edge: '#f7c80a', line: '#d3201f', ink: '#d3201f', accent: '#f7c80a', shop: 'Select' },
  AXION: { name: 'AXION energy', edge: '#f1eff3', line: '#c0127a', ink: '#5b2482', accent: '#5b2482', shop: 'Spot' },
  PUMA: { name: 'PUMA', edge: '#0b7a45', line: '#d5281e', ink: '#ffffff', accent: '#0b7a45', shop: 'Super 7' },
  GULF: { name: 'Gulf', edge: '#f26a1b', line: '#16336f', ink: '#16336f', accent: '#f26a1b', shop: 'MINIMERCADO' },
  DAPSA: { name: 'DAPSA', edge: '#e9e9e6', line: '#c9252b', ink: '#1c3f86', accent: '#1c3f86', shop: 'MINIMERCADO' },
  BLANCA: { name: 'COMBUSTIBLES', edge: '#e4e2da', line: '#3a6ea5', ink: '#2c3a4a', accent: '#8c949b', shop: 'KIOSCO · BAR' },
}
const lookOf = (s: PetrolStation): Look => LOOKS[s.brand] ?? LOOKS.BLANCA!

const lettering = (text: string, ink: string, back: string): Paint => (g, w, h) => {
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${h * 0.74}px "Arial Black", Arial, sans-serif`
  g.fillText(text, w / 2, h * 0.54, w * 0.94)
}
/** The products on the totem. */
const products = (gas: boolean): Paint => (g, w, h) => {
  g.fillStyle = '#15181c'
  g.fillRect(0, 0, w, h)
  const rows = ['SÚPER', 'PREMIUM', 'DIESEL', 'DIESEL +', ...(gas ? ['GNC'] : [])]
  rows.forEach((t, i) => {
    const y = ((i + 0.5) * h) / rows.length
    g.fillStyle = ['#2f9e57', '#c43a31', '#3c4650', '#7c6a2c', '#2f6fb0'][i]!
    g.fillRect(8, y - h / rows.length / 2 + 6, w - 16, h / rows.length - 12)
    g.fillStyle = '#fff'
    g.font = '900 25px Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(t, w / 2, y + 1, w - 28)
  })
}
/** Three metres of shop window: door, fridges, shelves, a coffee machine. */
const window_: Paint = (g, w, h) => {
  g.fillStyle = '#fff1d2'
  g.fillRect(0, 0, w, h)
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 17; i++) {
      g.fillStyle = ['#c9382e', '#e9b93a', '#2f7ec0', '#3f9b57', '#f1ede2', '#8a4a9c'][(i * 7 + r * 5) % 6]!
      g.fillRect(6 + i * 7, 54 + r * 38 - ((i * 3) % 7), 5.5, 20 + ((i * 3) % 7))
      if (i === 16) {
        g.fillStyle = '#b8a98a'
        g.fillRect(4, 74 + r * 38, 122, 3)
      }
    }
  g.fillStyle = '#bfe4f2'
  g.fillRect(132, 40, 54, 166)
  for (let r = 0; r < 5; r++)
    for (let i = 0; i < 7; i++) {
      g.fillStyle = ['#b3261e', '#1f6b3a', '#e07b1a', '#214d8f'][(i + r) % 4]!
      g.fillRect(135 + i * 7, 48 + r * 32, 5, 22)
    }
  g.fillStyle = 'rgba(40,52,60,.2)'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#e9ebec'
  for (const x of [0, 126, 190, w - 6]) g.fillRect(x, 0, 6, h)
  g.fillRect(0, 0, w, 6)
  g.fillRect(0, 28, w, 5)
  g.fillRect(0, h - 26, 126, 26)
  g.fillStyle = '#7d858a'
  g.fillRect(200, 110, 4, 44)
}

function build(s: PetrolStation, cells: ReturnType<typeof boards>['cells']) {
  const look = lookOf(s)
  const id = LOOKS[s.brand] ? s.brand : 'BLANCA'
  const solid = new Maker(cells)
  const lit = new Maker(cells)
  const floor = new Maker(cells)
  for (const ring of s.canopies) {
    floor.slab(ring, 0.045, '#8d8c86')
    solid.slab(ring, UNDER, '#eceded', false).slab(ring, UNDER + EDGE - 0.12, '#a9adae')
    for (const { at, length } of sides(ring)) {
      solid.box(at, 0, UNDER + EDGE / 2, -0.06, length + 0.12, EDGE, 0.14, look.edge)
      lit.box(at, 0, UNDER + 0.1, 0.03, length + 0.16, 0.2, 0.08, look.line)
      const wide = Math.min(length * 0.6, (EDGE - 0.3) * lit.aspect(`edge${id}`))
      if (length > 5.5) lit.board(at, 0, UNDER + 0.2 + (EDGE - 0.22) / 2, 0.02, wide, wide / lit.aspect(`edge${id}`), `edge${id}`)
    }
  }
  for (const at of s.pumps) {
    solid.box(at, 0, 0.09, 0, 5, 0.18, 1.15, '#c9c7bf').box(at, -2.45, 0.1, 0, 0.12, 0.2, 1.17, '#e0b51c').box(at, 2.45, 0.1, 0, 0.12, 0.2, 1.17, '#e0b51c')
    solid.box(at, 0, UNDER / 2, 0, 0.34, UNDER, 0.34, '#f0f0ee').box(at, 0, 0.75, 0, 0.42, 1.15, 0.42, look.accent)
    for (const x of [-1.35, 1.35]) {
      solid.box(at, x, 1.05, 0, 0.95, 1.75, 0.5, '#eef0f0').box(at, x, 2.02, 0, 1.05, 0.34, 0.56, look.accent).box(at, x, 0.4, 0, 0.99, 0.45, 0.54, look.accent)
      for (const z of [-1, 1]) {
        lit.board(at, x, 1.62, z * 0.262, 0.62, 0.3, '', '#9fd0c0', z < 0 ? Math.PI : 0)
        for (const [k, c] of [[-0.3, '#2f9e57'], [0, '#c43a31'], [0.3, '#22262a']] as const) solid.box(at, x + k, 1.12, z * 0.3, 0.09, 0.34, 0.12, c).box(at, x + k, 0.75, z * 0.29, 0.035, 0.6, 0.04, '#17191b')
      }
    }
    // The lamps in the ceiling over the cars.
    for (const x of [-1.7, 1.7]) for (const z of [-2.1, 2.1]) lit.box(at, x, UNDER - 0.03, z, 0.75, 0.05, 0.75, '#ffffff')
  }
  if (s.shop) {
    const [x, z, yaw, w, d] = s.shop
    const at = [x, z, yaw] as const
    solid.box(at, 0, 1.75, 0, w, 3.5, d, '#e6e4dc').box(at, 0, 3.55, 0, w + 0.3, 0.12, d + 0.3, '#9da1a2').box(at, 0, 3.15, d / 2 + 0.3, w + 0.1, 0.72, 0.6, look.edge)
    const n = Math.max(1, Math.round(w / 3))
    for (let i = 0; i < n; i++) lit.board(at, ((i + 0.5) / n - 0.5) * (w - 0.3), 1.42, d / 2 + 0.02, (w - 0.3) / n, 2.7, 'window')
    const wide = Math.min(w * 0.7, 0.55 * lit.aspect(`shop${id}`))
    lit.board(at, 0, 3.17, d / 2 + 0.615, wide, wide / lit.aspect(`shop${id}`), `shop${id}`)
  }
  if (s.totem) {
    solid.box(s.totem, 0, 0.15, 0, 2, 0.3, 0.8, '#bdbab1').box(s.totem, 0, 3.4, 0, 1.7, 6.4, 0.36, look.accent).box(s.totem, 0, 6.65, 0, 1.76, 0.14, 0.42, look.line)
    for (const [z, turn] of [[0.19, 0], [-0.19, Math.PI]] as const) lit.board(s.totem, 0, 5.75, z, 1.62, 1.35, `totem${id}`, '#ffffff', turn).board(s.totem, 0, 3.45, z, 1.5, 2.9, s.gas ? 'gas' : 'liquid', '#ffffff', turn)
  }
  return { solid: solid.geometry(), lit: lit.geometry(), floor: floor.geometry(true) }
}

function Station({ s, kit }: { s: PetrolStation; kit: { cells: ReturnType<typeof boards>['cells']; solid: MeshStandardMaterial; lit: MeshStandardMaterial } }) {
  const g = useMemo(() => build(s, kit.cells), [s, kit])
  useDisposeOnUnmount(g, (k) => {
    k.solid.dispose(); k.lit.dispose(); k.floor.dispose()
  })
  const posts = useMemo<Post[]>(() => [
    ...s.pumps.flatMap(([x, z, yaw]) => [-1.35, 0, 1.35].map((k): Post => [x + k * Math.cos(yaw), z - k * Math.sin(yaw), k ? 0.5 : 0.24, k ? 2.2 : UNDER])),
    ...(s.totem ? [-0.6, 0, 0.6].map((k): Post => [s.totem![0] + k * Math.cos(s.totem![2]), s.totem![1] - k * Math.sin(s.totem![2]), 0.3, 6.5]) : []),
  ], [s])
  return (
    <>
      <mesh geometry={g.solid} material={kit.solid} castShadow receiveShadow />
      <mesh geometry={g.lit} material={kit.lit} />
      <mesh geometry={g.floor} material={kit.solid} receiveShadow />
      <StreetSolids posts={posts} />
      {s.shop && (
        <RigidBody type="fixed" colliders={false} position={[s.shop[0], 0, s.shop[1]]} rotation={[0, s.shop[2], 0]}>
          <CuboidCollider args={[s.shop[3] / 2, 1.8, s.shop[4] / 2]} position={[0, 1.8, 0]} />
        </RigidBody>
      )}
    </>
  )
}

/** The petrol stations near the player. */
export function PetrolStations() {
  const kit = useMemo(() => {
    const list: Record<string, readonly [number, number, Paint]> = { window: [224, 224, window_], gas: [128, 248, products(true)], liquid: [128, 248, products(false)] }
    for (const [id, l] of Object.entries(LOOKS)) {
      list[`edge${id}`] = [Math.round(28 + l.name.length * 40), 56, lettering(l.name, l.ink, l.edge)]
      list[`shop${id}`] = [Math.round(28 + l.shop.length * 34), 48, lettering(l.shop, l.ink, l.edge)]
      list[`totem${id}`] = [144, 120, (g, w, h) => {
        lettering(l.name.split(' ')[0]!, l.ink, l.edge)(g, w, h * 0.86)
        g.fillStyle = l.line
        g.fillRect(0, h * 0.86, w, h * 0.14)
      }]
    }
    const { map, cells } = boards(list, 1024, 1024)
    return { map, cells, solid: new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6 }), lit: new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.45, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12 }) }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    k.map.dispose(); k.solid.dispose(); k.lit.dispose()
  })
  useEffect(() => {
    const glow = { target: kit.lit as unknown as Record<string, unknown>, prop: 'emissiveIntensity', base: 0.12, gain: 0.95 }
    nightGlows.push(glow)
    return () => void nightGlows.splice(nightGlows.indexOf(glow), 1)
  }, [kit])
  const [near, setNear] = useState<readonly PetrolStation[]>([])
  const state = useRef({ t: 9, key: '' })
  useFrame((_, dt) => {
    const st = state.current
    st.t += dt
    if (st.t < 0.8) return
    st.t = 0
    const { x, z } = playerRig.position
    const list = PETROL_STATIONS.filter((s) => {
      const [a, b] = middle(s)
      return Math.hypot(a - x, b - z) < SHOWN
    })
    const key = list.map((s) => PETROL_STATIONS.indexOf(s)).join()
    if (key === st.key) return
    st.key = key
    setNear(list)
  })
  return near.map((s) => <Station key={PETROL_STATIONS.indexOf(s)} s={s} kit={kit} />)
}
