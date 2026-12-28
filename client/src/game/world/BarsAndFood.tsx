import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BoxGeometry, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, type InstancedMesh, Matrix4, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { playerRig } from '../player/rig'
import { nightGlows } from '../timeOfDay'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { boards, Maker, type Paint, type Spot } from './kit'
import { styleOf, VENUES, type Venue, type VenueKind } from './venues'

const SHOWN = 150
/** Names at a time, each with its strip of the texture. */
const [COLS, ROWS] = [4, 16]
const MOST = COLS * ROWS
const TABLES = 320

/** What is seen through the window: a lit room with whatever each kind of place has. */
const room = (back: string, draw: Paint, frame: string): Paint => (g, w, h) => {
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  draw(g, w, h)
  g.fillStyle = 'rgba(20,24,28,.18)'
  g.fillRect(0, 0, w, h)
  g.fillStyle = frame
  for (const x of [0, w * 0.32, w * 0.66, w - 7]) g.fillRect(x, 0, 7, h)
  for (const y of [0, h * 0.24, h - 9]) g.fillRect(0, y, w, 9)
  g.fillRect(w * 0.66, h * 0.86, w * 0.34, h * 0.14)
  g.fillRect(0, h * 0.86, w * 0.32, h * 0.14)
  g.fillStyle = '#d8c48a'
  g.fillRect(w * 0.36, h * 0.52, 4, h * 0.16)
}
const lamps = (g: CanvasRenderingContext2D, w: number, y: number): void => {
  for (let i = 0; i < 5; i++) {
    const x = ((i + 0.5) * w) / 5
    const glow = g.createRadialGradient(x, y, 2, x, y, 34)
    glow.addColorStop(0, '#fff2c4')
    glow.addColorStop(1, 'rgba(255,200,110,0)')
    g.fillStyle = glow
    g.fillRect(x - 34, y - 34, 68, 68)
  }
}
/** People at the tables, as shapes against the light. */
const people = (g: CanvasRenderingContext2D, w: number, h: number, ink: string): void => {
  g.fillStyle = ink
  for (let i = 0; i < 6; i++) {
    const [x, y] = [18 + i * (w / 6) + ((i * 13) % 9), h * 0.62 + ((i * 7) % 10)]
    g.beginPath()
    g.arc(x, y - 20, 8, 0, 7)
    g.fill()
    g.fillRect(x - 11, y - 11, 22, h - y)
  }
}
const ROOMS: Readonly<Record<VenueKind, Paint>> = {
  r: room('#d9a765', (g, w, h) => {
    g.fillStyle = '#8c4d2c'
    g.fillRect(0, h * 0.55, w, h * 0.45)
    g.fillStyle = '#f3ead2'
    for (const [x, y] of [[20, 74], [96, 68], [188, 78]] as const) g.fillRect(x, y, 34, 26)
    lamps(g, w, h * 0.36)
    people(g, w, h, '#4a2a1c')
  }, '#2b1d14'),
  b: room('#5a3018', (g, w, h) => {
    // Shelves of bottles.
    for (let r = 0; r < 3; r++) {
      g.fillStyle = '#2c160b'
      g.fillRect(0, h * 0.42 + r * 26, w, 3)
      for (let i = 0; i < 26; i++) {
        g.fillStyle = ['#d98a2b', '#3f7a45', '#c9d6c8', '#8e2a1f', '#e8c260'][(i * 3 + r) % 5]!
        g.fillRect(4 + i * 9, h * 0.42 + r * 26 - 17, 5, 17)
      }
    }
    lamps(g, w, h * 0.34)
    people(g, w, h, '#1d0f08')
  }, '#191310'),
  c: room('#ecd2a2', (g, w, h) => {
    g.fillStyle = '#7a5232'
    g.fillRect(0, h * 0.66, w, h * 0.34)
    g.fillStyle = '#c9ccce'
    g.fillRect(w * 0.36, h * 0.5, 58, 34)
    g.fillStyle = '#5e3b22'
    g.fillRect(10, 64, 60, 42)
    lamps(g, w, h * 0.36)
    people(g, w, h, '#5d3c26')
  }, '#4a3524'),
  i: room('#fff0ee', (g, w, h) => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, h * 0.6, w, h * 0.4)
    for (let i = 0; i < 12; i++) {
      g.fillStyle = ['#7b4a2d', '#f5c9d4', '#f7e7a6', '#c6e2b5', '#e8763f', '#fdfdf6'][i % 6]!
      g.fillRect(6 + i * 20, h * 0.54, 17, 13)
    }
    g.fillStyle = '#d94f70'
    g.fillRect(12, 62, w - 24, 20)
  }, '#e9edef'),
  f: room('#ffdf9f', (g, w, h) => {
    g.fillStyle = '#b52a1c'
    g.fillRect(0, h * 0.62, w, h * 0.38)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#2b1a12'
      g.fillRect(8 + i * 60, 60, 52, 34)
      g.fillStyle = '#f0b63c'
      g.beginPath()
      g.arc(34 + i * 60, 77, 12, 0, 7)
      g.fill()
    }
    lamps(g, w, h * 0.5)
  }, '#3b3733'),
}
/** A mirrored scroll in each corner, the way buses and old bars are painted. */
const filete: Paint = (g, w, h) => {
  g.fillStyle = '#183a63'
  g.fillRect(0, 0, w, h)
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    g.save()
    g.translate(w / 2, h / 2)
    g.scale(sx, sy)
    for (const [r, c] of [[0, '#f3cf5b'], [5, '#d9482f'], [10, '#7fc6d9']] as const) {
      g.strokeStyle = c
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(-10, -h / 2 + 12 + r)
      g.bezierCurveTo(-w * 0.2, -h * 0.55 + r, -w * 0.3, -h * 0.1, -w / 2 + 16 + r, -h * 0.12)
      g.arc(-w / 2 + 24 + r, -h * 0.24, 9, 1, 6)
      g.stroke()
    }
    g.restore()
  }
  g.fillStyle = '#f6d77a'
  g.strokeStyle = '#7a1c14'
  g.lineWidth = 3
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `italic 900 ${h * 0.42}px Georgia, serif`
  g.strokeText('Bar Blanco', w / 2, h / 2)
  g.fillText('Bar Blanco', w / 2, h / 2)
}
const crush: Paint = (g, w, h) => {
  g.fillStyle = '#f07a16'
  g.beginPath()
  g.arc(w / 2, h / 2, w / 2, 0, 7)
  g.fill()
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${h * 0.26}px Arial, sans-serif`
  g.fillText('NARANJA', w / 2, h * 0.38, w * 0.82)
  g.fillText('CRUSH', w / 2, h * 0.64, w * 0.82)
}

/** A table for two or four with its chairs, white so that each place tints its own. */
function table(): BufferGeometry {
  const parts: BufferGeometry[] = [new CylinderGeometry(0.36, 0.36, 0.04, 12).translate(0, 0.74, 0), new CylinderGeometry(0.03, 0.03, 0.72, 6).translate(0, 0.37, 0), new CylinderGeometry(0.2, 0.22, 0.03, 10).translate(0, 0.02, 0)]
  for (const s of [-1, 1]) {
    parts.push(new BoxGeometry(0.4, 0.04, 0.4).translate(s * 0.66, 0.45, 0), new BoxGeometry(0.035, 0.42, 0.38).translate(s * 0.85, 0.7, 0))
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) parts.push(new BoxGeometry(0.03, 0.45, 0.03).translate(s * 0.66 + a * 0.17, 0.225, b * 0.17))
  }
  return mergeGeometries(parts.map((p) => {
    p.setAttribute('color', new Float32BufferAttribute(new Float32Array(p.getAttribute('position').count * 3).fill(1), 3))
    return p.index ? p.toNonIndexed() : p
  }))
}

interface Kit {
  readonly cells: ReturnType<typeof boards>['cells']
}
function dress(list: readonly Venue[], slots: ReadonlyMap<number, number>, kit: Kit) {
  const [solid, lit] = [new Maker(kit.cells), new Maker(kit.cells)]
  const names = new Maker(new Map([...slots].map(([id, n]) => {
    const [c, r] = [n % COLS, Math.floor(n / COLS)]
    return [`${id}`, { u0: (c + 0.002) / COLS, u1: (c + 0.998) / COLS, v0: 1 - (r + 0.98) / ROWS, v1: 1 - (r + 0.02) / ROWS, aspect: 8 }]
  })))
  const tables: { at: Spot; x: number; z: number; color: string }[] = []
  for (const v of list) {
    const s = styleOf(v)
    v.fronts.forEach((f, side) => {
      const at: Spot = [f.x, f.z, f.yaw]
      // Under the balconies of the first floor; the old houses have one tall storey.
      const tall = f.height > 4.3 && f.height < 5.6
      const top = tall ? 3.95 : 3.02
      const w = f.width
      const band = tall ? 0.74 : 0.6
      const glass = top - band - 0.22
      // Piers, the band of the sign, and a window every three metres or so.
      const n = Math.max(1, Math.round(w / 3.1))
      const bay = w / n
      for (let i = 0; i <= n; i++) solid.box(at, (i / n - 0.5) * (w - 0.3), top / 2 - 0.2, 0.09, 0.3, top + 0.4, 0.18, s.wall)
      solid.box(at, 0, top - band / 2 - 0.1, 0.14, w, band + 0.2, 0.28, s.sign).box(at, 0, top + 0.02, 0.17, w + 0.1, 0.06, 0.34, s.wall)
      for (let i = 0; i < n; i++) lit.board(at, ((i + 0.5) / n - 0.5) * (w - 0.3), glass / 2, 0.06, bay - 0.3, glass, `room${v.kind}`)
      const long = Math.min(w * 0.92, (band - 0.1) * 8)
      if (s.extra === 'filete') lit.board(at, 0, top - band / 2 - 0.1, 0.3, Math.min(w * 0.96, 3.6), 0.86, 'filete')
      else names.board(at, 0, top - band / 2 - 0.1, 0.29, long, long / 8, `${v.id}`)
      if (s.awning) solid.awning(at, 0, glass + 0.12, 0.2, w - 0.2, Math.min(1.35, Math.max(0.8, f.pavement - 0.7)), tall ? 0.45 : 0.1, s.awning)
      // A small board across the pavement for the bars.
      if (v.kind === 'b' && !side && !s.awning) {
        const y = tall ? top + 0.55 : 2.66
        const sign: Spot = [f.x + (w / 2 - 0.3) * Math.cos(f.yaw) + 0.62 * Math.sin(f.yaw), f.z - (w / 2 - 0.3) * Math.sin(f.yaw) + 0.62 * Math.cos(f.yaw), f.yaw + Math.PI / 2]
        solid.box(sign, 0, y, 0, 1.1, 0.5, 0.1, s.sign)
        for (const [z, turn] of [[0.055, 0], [-0.055, Math.PI]] as const) names.board(sign, 0, y, z, 1.04, 0.13, `${v.id}`, '#ffffff', turn)
      }
      if (s.extra === 'crush' && !side) lit.board(at, w / 2 - 0.9, 1.7, 0.2, 1.1, 1.1, 'crush')
      if (s.extra === 'filete') {
        // Its iron pergola over the pavement.
        const out = Math.max(1.2, f.pavement - 0.5)
        for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) solid.box(at, x, 1.35, out, 0.07, 2.7, 0.07, '#23272a').box(at, x, 2.7, out / 2, 0.06, 0.08, out, '#23272a')
        for (let k = 0; k < 6; k++) solid.box(at, 0, 2.74, (out * (k + 0.5)) / 6, w - 0.1, 0.04, 0.04, '#23272a')
      }
      if (s.extra === 'guitar' && !side && f.height > 6) guitar(solid, at, w / 2 - 1.4, top + 0.2)
      const deep = f.pavement
      if (deep > 2.1 && v.kind !== 'f')
        for (let k = 0; k < Math.floor((w - 1) / 2.3); k++) {
          const x = (k - (Math.floor((w - 1) / 2.3) - 1) / 2) * 2.3
          if (Math.abs(x) < 0.6 && w > 5) continue
          for (let r = 0; r < (deep > 6 ? 2 : 1); r++) tables.push({ at, x, z: Math.min(deep - 0.6, 1.05 + r * 1.6), color: v.kind === 'i' ? '#f2f2ee' : v.kind === 'b' ? '#3a2a20' : '#7a5334' })
        }
    })
  }
  return { solid: solid.geometry(), lit: lit.geometry(), names: names.geometry(), tables: tables.slice(0, TABLES) }
}
/** Eight metres of electric guitar standing on the sign, neck up: the one Rock & Feller's has outside. */
function guitar(m: Maker, at: Spot, x: number, y: number): void {
  // Clear of the balconies.
  const z = 1.5
  // Body in slices: two bouts and a waist, with one horn cut away.
  for (let i = 0; i < 22; i++) {
    const t = (i + 0.5) / 22
    const half = 0.25 + 1.05 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.02)))) * (1 - 0.2 * t) - 0.24 * Math.exp(-(((t - 0.56) / 0.13) ** 2))
    const right = t > 0.8 ? half * 0.45 : half
    m.box(at, x + (right - half) / 2, y + t * 3.1, z, half + right, 0.142, 0.32, t < 0.08 || t > 0.93 ? '#7a2a10' : '#d98a1f')
  }
  m.box(at, x, y + 1.05, z + 0.18, 0.75, 0.16, 0.06, '#d9d9d4').box(at, x, y + 1.6, z + 0.18, 0.7, 0.24, 0.05, '#15130f').box(at, x, y + 2.3, z + 0.18, 0.7, 0.24, 0.05, '#15130f')
  m.box(at, x, y + 5, z + 0.1, 0.34, 4.2, 0.16, '#2a170d')
  for (let i = 0; i < 12; i++) m.box(at, x, y + 3.2 + i * 0.32, z + 0.19, 0.34, 0.02, 0.02, '#d8d4c4')
  m.box(at, x, y + 7.5, z + 0.08, 0.62, 0.9, 0.14, '#17120f')
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.box(at, x + s * 0.38, y + 7.25 + i * 0.25, z + 0.08, 0.16, 0.1, 0.08, '#d9d9d4')
  // The irons that hold it to the wall.
  for (const h of [1.2, 4.8]) m.box(at, x, y + h, z / 2, 0.1, 0.1, z, '#33363a')
}

const spot = new Matrix4()
const paint = new Color()

/** Fronts of the food places around the player, with tables on the pavement where there is room. */
export function BarsAndFood() {
  const kit = useMemo(() => {
    const { map, cells } = boards({ roomr: [240, 224, ROOMS.r], roomb: [240, 224, ROOMS.b], roomc: [240, 224, ROOMS.c], roomi: [240, 224, ROOMS.i], roomf: [240, 224, ROOMS.f], filete: [420, 100, filete], crush: [128, 128, crush] }, 1024, 512)
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 1024
    const plates = new CanvasTexture(canvas)
    plates.colorSpace = SRGBColorSpace
    plates.anisotropy = 4
    const lit = (m: CanvasTexture) => new MeshStandardMaterial({ map: m, vertexColors: true, roughness: 0.4, emissive: '#ffffff', emissiveMap: m, emissiveIntensity: 0.15 })
    return { map, cells, canvas, plates, solid: new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.7 }), lit: lit(map), names: lit(plates), table: table(), wood: new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }) }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    for (const o of [k.map, k.plates, k.solid, k.lit, k.names, k.table, k.wood]) o.dispose()
  })
  useEffect(() => {
    const glows = [kit.lit, kit.names].map((m) => ({ target: m as unknown as Record<string, unknown>, prop: 'emissiveIntensity', base: 0.15, gain: 0.8 }))
    nightGlows.push(...glows)
    return () => glows.forEach((g) => nightGlows.splice(nightGlows.indexOf(g), 1))
  }, [kit])
  const [shown, setShown] = useState<ReturnType<typeof dress> | null>(null)
  const seats = useRef<InstancedMesh>(null)
  const state = useRef({ t: 9, x: Infinity, z: Infinity, key: '', slots: new Map<number, number>() })

  useFrame((_, dt) => {
    const st = state.current
    st.t += dt
    if (st.t < 0.5) return
    st.t = 0
    const { x, z } = playerRig.position
    if (Math.hypot(x - st.x, z - st.z) < 25) return
    Object.assign(st, { x, z })
    const far = (v: Venue): number => Math.hypot(v.fronts[0]!.x - x, v.fronts[0]!.z - z)
    const list = VENUES.filter((v) => far(v) < SHOWN).sort((a, b) => far(a) - far(b)).slice(0, MOST)
    const key = list.map((v) => v.id).sort((a, b) => a - b).join()
    if (key === st.key) return
    st.key = key
    // Those that stay keep their strip; the new ones take the free ones.
    const ids = new Set(list.map((v) => v.id))
    for (const id of st.slots.keys()) if (!ids.has(id)) st.slots.delete(id)
    const used = new Set(st.slots.values())
    const g = kit.canvas.getContext('2d')!
    let next = 0
    let fresh = false
    for (const v of list) {
      if (st.slots.has(v.id)) continue
      while (used.has(next)) next++
      used.add(next)
      st.slots.set(v.id, next)
      fresh = true
      const s = styleOf(v)
      const [px, py] = [(next % COLS) * 512, Math.floor(next / COLS) * 64]
      g.fillStyle = s.sign
      g.fillRect(px, py, 512, 64)
      g.fillStyle = s.ink
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = v.kind === 'r' || v.kind === 'c' ? 'italic 700 46px Georgia, serif' : v.kind === 'b' ? '900 42px "Arial Narrow", Impact, sans-serif' : '900 42px Arial, sans-serif'
      g.fillText(v.kind === 'f' || v.kind === 'b' ? v.name.toUpperCase() : v.name, px + 256, py + 34, 492)
    }
    if (fresh) kit.plates.needsUpdate = true
    setShown(list.length ? dress(list, st.slots, kit) : null)
  })
  useEffect(() => {
    const mesh = seats.current
    if (!shown || !mesh) return
    shown.tables.forEach(({ at, x, z, color }, i) => {
      const [s, c] = [Math.sin(at[2]), Math.cos(at[2])]
      mesh.setMatrixAt(i, spot.makeRotationY(at[2] + ((i * 37) % 7) * 0.03).setPosition(at[0] + x * c + z * s, 0, at[1] - x * s + z * c))
      mesh.setColorAt(i, paint.set(color))
    })
    mesh.count = shown.tables.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    return () => {
      shown.solid.dispose(); shown.lit.dispose(); shown.names.dispose()
    }
  }, [shown])
  return (
    <>
      {shown && (
        <>
          <mesh geometry={shown.solid} material={kit.solid} castShadow receiveShadow />
          <mesh geometry={shown.lit} material={kit.lit} />
          <mesh geometry={shown.names} material={kit.names} />
        </>
      )}
      <instancedMesh ref={seats} args={[kit.table, kit.wood, TABLES]} count={0} frustumCulled={false} castShadow receiveShadow />
    </>
  )
}
