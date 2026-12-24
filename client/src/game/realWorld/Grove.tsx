import { useLayoutEffect, useMemo, useRef } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { Color, DoubleSide, MeshLambertMaterial, Object3D, type InstancedMesh, type Material } from 'three'
import { gpu } from '../gpu/registry'
import { StreetGeometry } from '../StreetKit'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { leafMap } from './leaves'
import type { Box } from '../world/types'
import type { TreeSet } from './trees'

// Camera-side branches fade out through screen-door dithering. Shadow passes stay intact.
function fadeBranches(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
    #include <alphatest_fragment>
    float coverage = smoothstep(1.3, 2.6, 1.0 / gl_FragCoord.w);
    if (coverage < fract(dot(floor(gl_FragCoord.xy), vec2(0.75487766, 0.56984029)))) discard;
  `)
}

function branchMaterial(map?: typeof leafMap): Material {
  const o = map ? { map, alphaTest: 0.45, side: DoubleSide } : { vertexColors: true }
  if (gpu.kit) return gpu.kit.branches(o)
  const m = new MeshLambertMaterial(o)
  m.onBeforeCompile = fadeBranches
  return m
}

const parts = ['Bark', 'Canopy', 'Cypress'] as const

export function Grove({ trees }: { trees: TreeSet }) {
  const { fogFar } = useQualitySettings()
  const bark = useRef<InstancedMesh>(null)
  const canopy = useRef<InstancedMesh>(null)
  const cypress = useRef<InstancedMesh>(null)
  const sprays = useRef<InstancedMesh>(null)
  const refs = [bark, canopy, cypress]
  const items = [trees.trunks, trees.crowns, trees.cones]
  const solid = useMemo(() => branchMaterial(), [])
  const leaves = useMemo(() => branchMaterial(leafMap), [])
  useDisposeOnUnmount(solid, (m) => m.dispose())
  useDisposeOnUnmount(leaves, (m) => m.dispose())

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
        <instancedMesh key={name} ref={refs[i] ?? null} args={[undefined, solid, items[i]?.length ?? 0]} castShadow receiveShadow>
          <StreetGeometry name={name} />
        </instancedMesh>
      ))}
      <instancedMesh ref={sprays} args={[undefined, leaves, trees.crowns.length * 3]}>
        <planeGeometry />
      </instancedMesh>
    </>
  )
}
