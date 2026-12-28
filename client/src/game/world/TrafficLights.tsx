import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import { BoxGeometry, type BufferGeometry, CircleGeometry, Color, CylinderGeometry, Float32BufferAttribute, type InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { playerRig } from '../player/rig'
import { StreetSolids, type Post } from '../realWorld/StreetSolids'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { lightAt, signalClock, signalsNear, type Light, type Signal, type StopLine } from './signals'

const SHOWN = 230
/** Posts at once: enough for the densest corner of the centre. */
const MOST = 260
/** Reach of the arm over the street, its height, and the height of the head on the post. */
const ARM = 3.7
const HIGH = 5.35
const LOW = 2.55
const PITCH = 0.3
const LIT: Readonly<Record<'red' | 'amber' | 'green', readonly [string, string]>> = { red: ['#ff2a18', '#2c0b08'], amber: ['#ffae1c', '#2b1d06'], green: ['#25ffa0', '#062418'] }
const ON: Readonly<Record<Light, readonly ('red' | 'amber' | 'green')[]>> = { red: ['red'], ready: ['red', 'amber'], green: ['green'], amber: ['amber'] }
const LAMPS = ['red', 'amber', 'green'] as const

const part = (g: BufferGeometry, color: string): BufferGeometry => {
  const c = new Color(color)
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}
/** Three lamps in a dark case with a visor each and a pale edge, looking towards +z. */
const head = (x: number, y: number): BufferGeometry[] => [
  part(new BoxGeometry(0.46, 1.08, 0.03).translate(x, y, -0.06), '#e8e4d6'),
  part(new BoxGeometry(0.42, 1.04, 0.04).translate(x, y, -0.05), '#141617'),
  part(new BoxGeometry(0.31, 0.95, 0.2).translate(x, y, 0.04), '#1d2022'),
  ...[1, 0, -1].map((k) => part(new BoxGeometry(0.27, 0.02, 0.17).translate(x, y + k * PITCH + 0.125, 0.21), '#1d2022')),
]
/** On the kerb to the right, the arm to its left over the lane. Origin at the foot; drivers come from +z. */
const post = (): BufferGeometry =>
  mergeGeometries([
    part(new CylinderGeometry(0.065, 0.1, HIGH + 0.25, 10).translate(0, (HIGH + 0.25) / 2, 0), '#4d5552'),
    part(new CylinderGeometry(0.16, 0.18, 0.35, 10).translate(0, 0.17, 0), '#3b413f'),
    part(new CylinderGeometry(0.04, 0.05, ARM, 8).rotateZ(Math.PI / 2).translate(-ARM / 2, HIGH + 0.05, 0), '#4d5552'),
    ...head(-ARM + 0.1, HIGH - 0.1),
    ...head(0, LOW),
  ])
const lamp = (): BufferGeometry => mergeGeometries([new CircleGeometry(0.105, 14).translate(-ARM + 0.1, HIGH - 0.1, 0.145), new CircleGeometry(0.105, 14).translate(0, LOW, 0.145)])

const m = new Matrix4()
const tint = new Color()

interface Shown { readonly s: Signal; readonly l: StopLine }
/** The traffic lights around the player, on the same clock the drivers go by. */
export function TrafficLights() {
  const kit = useMemo(() => ({ post: post(), lamp: lamp(), metal: new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }), glow: new MeshBasicMaterial() }), [])
  useDisposeOnUnmount(kit, (k) => {
    k.post.dispose(); k.lamp.dispose(); k.metal.dispose(); k.glow.dispose()
  })
  const posts = useRef<InstancedMesh>(null)
  const lamps = useRef<InstancedMesh>(null)
  const state = useRef({ t: 9, x: Infinity, z: Infinity, list: [] as Shown[], lights: [] as (Light | null)[] })
  const [solids, setSolids] = useState<Post[]>([])

  useFrame((_, dt) => {
    const st = state.current
    const [P, L] = [posts.current, lamps.current]
    st.t += dt
    if (st.t < 0.15 || !P || !L) return
    st.t = 0
    const { x, z } = playerRig.position
    if (Math.hypot(x - st.x, z - st.z) > 25) {
      Object.assign(st, { x, z })
      const all = [...signalsNear(x, z, SHOWN)].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
      st.list = all.flatMap((s) => s.lines.map((l) => ({ s, l }))).slice(0, MOST)
      st.lights = st.list.map(() => null)
      const solid: Post[] = []
      st.list.forEach(({ l }, i) => {
        const aside = l.width / 2 + 0.55
        const [px, pz] = [l.x - Math.cos(l.yaw) * aside, l.z + Math.sin(l.yaw) * aside]
        // It looks at whoever comes: the other way from their heading.
        m.makeRotationY(l.yaw + Math.PI).setPosition(px, 0, pz)
        P.setMatrixAt(i, m)
        solid.push([px, pz, 0.12, 5])
        LAMPS.forEach((_, k) => {
          L.setMatrixAt(i * 3 + k, m.clone().multiply(up[k]!))
        })
      })
      P.count = st.list.length
      L.count = st.list.length * 3
      P.instanceMatrix.needsUpdate = L.instanceMatrix.needsUpdate = true
      setSolids(solid)
    }
    const now = signalClock()
    let changed = false
    st.list.forEach(({ s, l }, i) => {
      const light = lightAt(s, l.turn, now)
      if (light === st.lights[i]) return
      st.lights[i] = light
      changed = true
      LAMPS.forEach((c, k) => {
        const on = ON[light].includes(c)
        L.setColorAt(i * 3 + k, tint.set(LIT[c][on ? 0 : 1]).multiplyScalar(on ? 2.6 : 1))
      })
    })
    if (changed && L.instanceColor) L.instanceColor.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={posts} args={[kit.post, kit.metal, MOST]} frustumCulled={false} castShadow />
      <instancedMesh ref={lamps} args={[kit.lamp, kit.glow, MOST * 3]} frustumCulled={false} />
      <StreetSolids posts={solids} />
    </>
  )
}
const up = [1, 0, -1].map((k) => new Matrix4().makeTranslation(0, k * PITCH, 0))
