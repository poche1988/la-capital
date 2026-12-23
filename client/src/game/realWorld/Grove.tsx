import { useLayoutEffect, useRef } from 'react'
import { CanvasTexture, Color, Object3D, type InstancedMesh } from 'three'
import { StreetGeometry } from '../StreetKit'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { createRng } from '../world/rng'
import type { Box } from '../world/types'
import type { TreeSet } from './trees'

/** Irregular sunlit leaf clusters break up the silhouette of nearby trees. */
function leaves() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')!
  const random = createRng(152)
  for (let i = 0; i < 92; i++) {
    const a = random() * Math.PI * 2
    const radius = 55 + random() * 54
    const x = Math.cos(a) * radius
    const y = Math.sin(a) * radius
    for (let j = 0; j < 26; j++) {
      const light = 70 - y * 0.15 + random() * 18
      g.fillStyle = 'hsl(74 42% ' + light + '%)'
      g.beginPath()
      g.ellipse(128 + x + random() * 26 - 13, 128 + y + random() * 24 - 12, 6, 2.8, random() * Math.PI, 0, Math.PI * 2)
      g.fill()
    }
  }
  return new CanvasTexture(canvas)
}

// Camera-side branches fade out through screen-door dithering. Shadow passes stay intact.
function fadeBranches(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
    #include <alphatest_fragment>
    float coverage = smoothstep(1.3, 2.6, 1.0 / gl_FragCoord.w);
    if (coverage < fract(dot(floor(gl_FragCoord.xy), vec2(0.75487766, 0.56984029)))) discard;
  `)
}

const leafMap = leaves()
const parts = ['Bark', 'Canopy', 'Cypress'] as const

export function Grove({ trees }: { trees: TreeSet }) {
  const { fogFar } = useQualitySettings()
  const bark = useRef<InstancedMesh>(null)
  const canopy = useRef<InstancedMesh>(null)
  const cypress = useRef<InstancedMesh>(null)
  const sprays = useRef<InstancedMesh>(null)
  const refs = [bark, canopy, cypress]
  const items = [trees.trunks, trees.crowns, trees.cones]

  useLayoutEffect(() => {
    const pivot = new Object3D()
    const tint = new Color()
    let x = Infinity
    let z = Infinity
    const update = (batch: InstancedMesh | null, source: readonly Box[], cards = false) => {
      if (!batch) return
      let count = 0
      const range = cards ? 56 : fogFar * 1.12
      for (const item of source) {
        const [px, py, pz] = item.position
        if ((x - px) ** 2 + (z - pz) ** 2 > range ** 2) continue
        tint.set(item.color)
        pivot.position.set(px, py, pz)
        pivot.scale.set(...item.scale)
        if (cards) pivot.scale.multiplyScalar(1.27)
        for (let i = 0; i < (cards ? 3 : 1); i++) {
          pivot.rotation.set(cards ? 0.24 : 0, px + pz + i * Math.PI / 3, 0, 'YXZ')
          pivot.updateMatrix()
          batch.setMatrixAt(count, pivot.matrix)
          batch.setColorAt(count++, tint)
        }
      }
      batch.count = count
      batch.visible = count > 0
      if (count) {
        batch.instanceMatrix.needsUpdate = true
        if (batch.instanceColor) batch.instanceColor.needsUpdate = true
        batch.computeBoundingSphere()
      }
    }
    const refresh = () => {
      const pos = playerRig.position
      if (Math.hypot(pos.x - x, pos.z - z) < 10) return
      x = pos.x
      z = pos.z
      update(bark.current, trees.trunks)
      update(canopy.current, trees.crowns)
      update(cypress.current, trees.cones)
      update(sprays.current, trees.crowns, true)
    }
    refresh()
    const timer = window.setInterval(refresh, 400)
    return () => window.clearInterval(timer)
  }, [trees, fogFar])

  return (
    <>
      {parts.map((name, i) => (
        <instancedMesh key={name} ref={refs[i] ?? null} args={[undefined, undefined, items[i]?.length ?? 0]} castShadow receiveShadow>
          <StreetGeometry name={name} />
          <meshLambertMaterial onBeforeCompile={fadeBranches} vertexColors />
        </instancedMesh>
      ))}
      <instancedMesh ref={sprays} args={[undefined, undefined, trees.crowns.length * 3]}>
        <planeGeometry />
        <meshLambertMaterial onBeforeCompile={fadeBranches} map={leafMap} alphaTest={0.45} side={2} />
      </instancedMesh>
    </>
  )
}
