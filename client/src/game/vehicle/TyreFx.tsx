import { fleet } from './fleet'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import {
  CanvasTexture,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from 'three'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { weather } from '../weather/weather'
import { drive } from './vehicleStore'

const MAX_MARKS = 900
const MARK_WIDTH = 0.2
const MARK_STEP = 0.3 // metres between segments
const PUFFS = 96

interface Puff {
  readonly sprite: Sprite
  readonly material: SpriteMaterial
  life: number
  max: number
  vx: number
  vy: number
  vz: number
  grow: number
  alpha: number
}

/** Soft round blob for smoke and spray, drawn once on a canvas (no texture file). */
function puffTexture(): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

interface TyreField {
  readonly root: Group
  readonly marks: InstancedMesh
  update(dt: number): void
  dispose(): void
}

function createTyreField(): TyreField {
  const root = new Group()
  // Skid marks: flat dark strips on the asphalt, recycled oldest-first.
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const markMaterial = new MeshBasicMaterial({ color: '#0b0b0c', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  const marks = new InstancedMesh(geometry, markMaterial, MAX_MARKS)
  marks.count = 0
  marks.frustumCulled = false
  marks.renderOrder = 2
  root.add(marks)
  let nextMark = 0
  const last: ({ x: number; y: number; z: number } | null)[] = [null, null]
  const dummy = new Object3D()

  // Smoke and spray: a small pool of sprites, each with its own fading material.
  const texture = puffTexture()
  const puffs: Puff[] = Array.from({ length: PUFFS }, () => {
    const material = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0, fog: true })
    const sprite = new Sprite(material)
    sprite.visible = false
    root.add(sprite)
    return { sprite, material, life: 0, max: 1, vx: 0, vy: 0, vz: 0, grow: 1, alpha: 0 }
  })
  let nextPuff = 0
  const owed = [0, 0]

  const emit = (x: number, y: number, z: number, wet: boolean): void => {
    const p = puffs[nextPuff]!
    nextPuff = (nextPuff + 1) % PUFFS
    const speed = drive.fx.speed
    const back = Math.sign(speed) * -1
    p.life = 0
    p.max = wet ? 0.55 : 1.4
    p.vx = (Math.random() - 0.5) * 1.2 + Math.sin(drive.car.yaw) * back * Math.min(4, Math.abs(speed) * 0.25)
    p.vz = (Math.random() - 0.5) * 1.2 + Math.cos(drive.car.yaw) * back * Math.min(4, Math.abs(speed) * 0.25)
    p.vy = wet ? 1.6 + Math.random() : 0.6 + Math.random() * 0.6
    p.grow = wet ? 1.8 : 3.2
    p.alpha = wet ? 0.28 : 0.42
    p.material.color.set(wet ? '#d6dee8' : '#e4e1dc')
    p.sprite.position.set(x, y + 0.2, z)
    p.sprite.scale.setScalar(0.5)
    p.sprite.visible = true
  }

  return {
    root,
    marks,
    update(dt: number): void {
      const fx = drive.fx
      const wet = weather.wet > 0.35
      const speed = Math.abs(fx.speed)
      for (let w = 0; w < 2; w++) {
        const x = fx.rear[w * 3]!
        const y = fx.rear[w * 3 + 1]!
        const z = fx.rear[w * 3 + 2]!
        // Rubber only marks dry asphalt; on a wet street the water takes it.
        if (fx.skid > 0.15 && !wet) {
          const l = last[w]
          if (!l) last[w] = { x, y, z }
          else {
            const dx = x - l.x
            const dz = z - l.z
            const d = Math.hypot(dx, dz)
            if (d >= MARK_STEP) {
              if (d < 3) {
                dummy.position.set((x + l.x) / 2, Math.max(y, l.y) + 0.012, (z + l.z) / 2)
                dummy.rotation.set(0, Math.atan2(dx, dz), 0)
                dummy.scale.set(MARK_WIDTH, 1, d + 0.04)
                dummy.updateMatrix()
                marks.setMatrixAt(nextMark, dummy.matrix)
                nextMark = (nextMark + 1) % MAX_MARKS
                marks.count = Math.min(MAX_MARKS, marks.count + 1)
                marks.instanceMatrix.needsUpdate = true
              }
              last[w] = { x, y, z }
            }
          }
        } else last[w] = null
        // Puffs: tyre smoke while sliding on dry asphalt; spray off a wet street whenever moving fast.
        const rate = wet ? (speed > 5 ? speed * 0.9 + fx.skid * 20 : 0) : fx.skid * 26
        owed[w] = owed[w]! + rate * dt
        while (owed[w]! >= 1) {
          owed[w] = owed[w]! - 1
          emit(x, y, z, wet)
        }
      }
      for (const car of fleet.live.values()) {
        const damage = car.damage
        if (damage.severity < .32) continue
        damage.smoke += dt * (3 + 8*damage.severity)
        if (damage.smoke < 1) continue
        damage.smoke -= 1
        const fx = Math.sin(car.car.yaw), fz = Math.cos(car.car.yaw)
        const p = puffs[nextPuff]!
        const hood = car.spec.nose * .71
        emit(car.x + fx*hood, car.y + car.spec.lampY, car.z + fz*hood, false)
        p.material.color.set(damage.severity > .75 ? '#292726' : '#959897')
        p.alpha = .32 + .53*damage.severity
        p.vy = 1.35 + Math.random()*.7
        p.vx = .32 + fx*car.car.speed*.15
        p.vz = .14 + fz*car.car.speed*.15
        p.max = 2.4
        p.grow = 2.2
      }
      for (const p of puffs) {
        if (!p.sprite.visible) continue
        p.life += dt
        const t = p.life / p.max
        if (t >= 1) {
          p.sprite.visible = false
          continue
        }
        p.sprite.position.set(p.sprite.position.x + p.vx * dt, p.sprite.position.y + p.vy * dt, p.sprite.position.z + p.vz * dt)
        p.vx *= 1 - dt * 1.5
        p.vz *= 1 - dt * 1.5
        p.sprite.scale.setScalar(0.5 + p.grow * t)
        p.material.opacity = p.alpha * (1 - t) * Math.min(1, t * 8)
      }
    },
    dispose(): void {
      geometry.dispose()
      markMaterial.dispose()
      marks.dispose()
      texture.dispose()
      for (const p of puffs) p.material.dispose()
    },
  }
}

/**
 * Tyre effects of the player's car: black skid marks that stay on dry asphalt (handbrake turns, drifts, locked
 * brakes, burnouts), white tyre smoke while sliding, and water spray off the wheels on a wet street.
 */
export function TyreFx() {
  const field = useMemo(() => createTyreField(), [])
  useDisposeOnUnmount(field, (f) => f.dispose())
  useFrame((_, delta) => field.update(Math.min(delta, 0.1)))
  return <primitive object={field.root} />
}
