import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useMemo, useRef } from 'react'
import { CanvasTexture, Color, ConeGeometry, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Vector3 } from 'three'
import { reliefAt } from '../../world/relief'
import { sfx } from '../audio/sfx'
import { coloursOf, useCast } from '../player/cast'
import { playerRig } from '../player/rig'
import { commitCrime } from '../police/wanted'
import { trespassAt } from '../social/defend'
import { combat } from './combat'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { fleet } from '../vehicle/fleet'
import { dotSize, isSpray, paintOf, SPRAY_REACH, strokePoints, tools } from './tools'

/** Dots of paint kept: the oldest ones make room for the new. */
const DOTS = 6000
/** Metres at which a patrol sees somebody painting, and seconds between two reports. */
const SEEN_FROM = 35
const REPORT_EVERY = 2.5

const dummy = new Object3D()
const tint = new Color()
const eye = new Vector3()
const look = new Vector3()
const from = new Vector3()
const ahead = new Vector3()
const gone = new Matrix4().makeScale(0, 0, 0)

function dotTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, 'rgba(255,255,255,1)')
  fade.addColorStop(0.55, 'rgba(255,255,255,0.92)')
  fade.addColorStop(0.75, 'rgba(255,255,255,0.35)')
  fade.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

/**
 * Freehand painting with the cans: a line of soft dots where the view meets a wall or the ground, within reach. It stays
 * on this device; when there is a server for it, that is what must decide and share the paint.
 */
export function Graffiti() {
  const { world, rapier } = useRapier()
  const camera = useThree((s) => s.camera)
  const kit = useMemo(() => {
    const map = dotTexture()
    const dots = new InstancedMesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), DOTS)
    dots.frustumCulled = false
    dots.receiveShadow = true
    dots.setColorAt(0, tint.set('#fff'))
    dots.count = 0
    // Opens along +z from the nozzle.
    const mist = new Mesh(new ConeGeometry(0.5, 1, 14, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide }))
    mist.visible = false
    mist.frustumCulled = false
    return { map, dots, mist }
  }, [])
  useDisposeOnUnmount(kit, ({ map, dots, mist }) => {
    map.dispose()
    dots.geometry.dispose()
    ;(dots.material as MeshStandardMaterial).dispose()
    dots.dispose()
    mist.geometry.dispose()
    ;(mist.material as MeshBasicMaterial).dispose()
    sfx.spray(false)
  })
  const state = useRef({ next: 0, last: null as Vector3 | null, facing: new Vector3(), report: 0, hiss: false, drip: 0, foreign: new Set<number>() })

  useFrame((_, delta) => {
    const s = state.current
    const { dots, mist } = kit
    s.report = Math.max(0, s.report - delta)
    // Whoever is knocked out finds it painted over.
    if (s.foreign.size && combat.player.downT > 1) {
      for (const i of s.foreign) dots.setMatrixAt(i, gone)
      s.foreign.clear()
      dots.instanceMatrix.needsUpdate = true
      combat.note = { text: 'Te taparon la pintada', until: performance.now() + 4500 }
    }
    const tool = tools.held
    const on = tools.painting && isSpray(tool)
    if (on !== s.hiss) sfx.spray((s.hiss = on))
    mist.visible = on
    if (!on || !isSpray(tool)) {
      s.last = null
      return
    }
    // The view is on the relief and the walls stand on flat ground: undo it at the eye and at arm's length.
    camera.getWorldDirection(look)
    ahead.copy(camera.position).addScaledVector(look, SPRAY_REACH + 2)
    ahead.y -= reliefAt(ahead.x, ahead.z)
    eye.copy(camera.position)
    eye.y -= reliefAt(eye.x, eye.z)
    look.copy(ahead).sub(eye).normalize()
    const me = playerRig.position
    const gap = look.dot(from.set(me.x, me.y + 1.4, me.z).sub(eye))
    from.copy(eye).addScaledVector(look, Math.max(0, gap - 0.25))
    const flags = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS
    const hit = world.castRayAndGetNormal(new rapier.Ray(from, look), SPRAY_REACH, true, flags, undefined, undefined, playerRig.body ?? undefined)
    const { id } = useCast.getState()
    const club = coloursOf(id, false)!
    const colour = paintOf(tool, club)[1]
    const reach = hit?.timeOfImpact ?? 1.4
    const spot = from.clone().addScaledVector(look, reach)
    const material = mist.material as MeshBasicMaterial
    material.color.set(colour)
    material.opacity = hit ? 0.2 : 0.12
    mist.position.copy(tools.nozzle)
    mist.lookAt(spot)
    const length = tools.nozzle.distanceTo(spot)
    const wide = dotSize(reach) * (hit ? 1 : 2.2)
    mist.scale.set(wide, wide, length)
    if (!hit) {
      s.last = null
      return
    }
    const n = hit.normal
    const foreign = trespassAt(spot.x, spot.z, club)
    combat.trespass = foreign
    // Pavements and streets are drawn a little above the ground they stand on.
    if (n.y > 0.7) spot.y = Math.max(spot.y, 0.09)
    if (s.last && s.facing.x * n.x + s.facing.y * n.y + s.facing.z * n.z < 0.7) s.last = null
    s.facing.set(n.x, n.y, n.z)
    const still = s.last !== null && s.last.distanceTo(spot) < 0.004
    const put = (at: Vector3, size: number, tall = 1): void => {
      dummy.position.copy(at).addScaledVector(s.facing, 0.012)
      dummy.up.set(0, Math.abs(n.y) > 0.9 ? 0 : 1, Math.abs(n.y) > 0.9 ? 1 : 0)
      dummy.lookAt(dummy.position.x + n.x, dummy.position.y + n.y, dummy.position.z + n.z)
      dummy.scale.set(size, size * tall, 1)
      dummy.updateMatrix()
      dots.setMatrixAt(s.next, dummy.matrix)
      dots.setColorAt(s.next, tint)
      if (foreign) s.foreign.add(s.next)
      else s.foreign.delete(s.next)
      s.next = (s.next + 1) % DOTS
      dots.count = Math.max(dots.count, s.next || DOTS)
    }
    tint.set(colour)
    if (!still) for (const p of strokePoints(s.last, spot)) put(p, dotSize(reach) * (0.92 + Math.random() * 0.16))
    // Held still on a wall, the paint runs.
    s.drip = still && Math.abs(n.y) < 0.5 ? s.drip + delta : 0
    if (s.drip > 0.7) {
      s.drip = 0
      const run = 0.12 + Math.random() * 0.3
      put(spot.clone().add(ahead.set((Math.random() - 0.5) * 0.06, -run / 2, 0)), 0.03, run / 0.03)
    }
    if (!still || !s.last) s.last = spot
    dots.instanceMatrix.needsUpdate = true
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true
    if (s.report <= 0) {
      s.report = REPORT_EVERY
      for (const v of fleet.live.values()) {
        if (v.role !== 'police' || Math.hypot(v.x - me.x, v.z - me.z) > SEEN_FROM) continue
        commitCrime('paint')
        break
      }
    }
  })
  return (
    <>
      <primitive object={kit.dots} />
      <primitive object={kit.mist} />
    </>
  )
}
