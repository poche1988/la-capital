import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { BufferAttribute, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Sprite, SpriteMaterial } from 'three'
import { reliefAt } from '../../world/relief'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { puffTexture } from '../fx/puff'
import { drops, DROPS, rings, RINGS } from './splashes'

function ringTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 30, 64, 64, 63)
  for (const [at, alpha] of [[0, 0], [0.35, 0.1], [0.55, 0.05], [0.8, 0.75], [0.9, 0.35], [1, 0]] as const) grad.addColorStop(at, `rgba(235,244,246,${alpha})`)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

function createField() {
  const root = new Group()
  const puff = puffTexture()
  const circle = ringTexture()
  const spray = Array.from({ length: DROPS }, () => {
    const material = new SpriteMaterial({ map: puff, color: '#e3edf0', transparent: true, depthWrite: false, opacity: 0 })
    const sprite = new Sprite(material)
    sprite.visible = false
    root.add(sprite)
    return sprite
  })
  // Rings lie on level water: they carry their own height instead of following the river bed.
  const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  plane.setAttribute('aLift', new BufferAttribute(new Float32Array(4), 1))
  const waves = Array.from({ length: RINGS }, () => {
    const material = new MeshBasicMaterial({ map: circle, transparent: true, depthWrite: false, opacity: 0 })
    material.defines = { ...material.defines, RELIEF_LEVEL: '' }
    const mesh = new Mesh(plane, material)
    mesh.visible = mesh.frustumCulled = false
    mesh.renderOrder = 3
    root.add(mesh)
    return mesh
  })
  return {
    root,
    update(dt: number): void {
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]!
        d.life += dt
        d.vy -= 11 * dt
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.z += d.vz * dt
        if (d.life > d.max || (d.vy < 0 && d.y < d.floor)) drops.splice(i, 1)
      }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i]!.life += dt) > rings[i]!.max) rings.splice(i, 1)
      spray.forEach((s, i) => {
        const d = drops[i]
        s.visible = !!d
        if (!d) return
        s.position.set(d.x, d.y, d.z)
        s.scale.setScalar(d.size * (0.7 + d.life))
        s.material.opacity = 0.62 * (1 - d.life / d.max)
      })
      waves.forEach((m, i) => {
        const r = rings[i]
        m.visible = !!r
        if (!r) return
        const t = r.life / r.max
        m.position.set(r.x, r.y + reliefAt(r.x, r.z) + 0.03, r.z)
        m.scale.setScalar(0.3 + r.reach * Math.sqrt(t))
        ;(m.material as MeshBasicMaterial).opacity = 0.55 * (1 - t)
      })
    },
    dispose(): void {
      puff.dispose()
      circle.dispose()
      plane.dispose()
      for (const s of spray) s.material.dispose()
      for (const m of waves) (m.material as MeshBasicMaterial).dispose()
      drops.length = rings.length = 0
    },
  }
}

/** Splashes, wakes and rings on the river, the lagoons and the lake. */
export function WaterFx() {
  const field = useMemo(createField, [])
  useDisposeOnUnmount(field, (f) => f.dispose())
  useFrame((_, delta) => field.update(Math.min(delta, 0.05)))
  return <primitive object={field.root} />
}
