import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { AnimationMixer, Color, LoopOnce, Mesh, MeshStandardMaterial, type AnimationAction } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { gpu } from '../gpu/registry'

const second = import.meta.env.BASE_URL + 'park/walker_female.glb'
useGLTF.preload(second, false, true)
const url = import.meta.env.BASE_URL + 'park/walker.glb'
useGLTF.preload(url, false, true)
/** Punches, hit reactions and the knockdown fall (CC0 Quaternius UAL), bound to the same bones by name. */
const fightUrl = import.meta.env.BASE_URL + 'park/fight.glb'
useGLTF.preload(fightUrl, false, true)

// Both LODs use the same atlas and palette. The UV bands are authored in park_people.py.
export function walkerMaterial(base: MeshStandardMaterial, shirt?: Color) {
  if (gpu.kit) return gpu.kit.walker(base, shirt)
  const material = base.clone()
  material.customProgramCacheKey = () => (shirt ? 'walker-rig' : 'walker-instances')
  material.onBeforeCompile = (shader) => {
    if (shirt) {
      shader.uniforms.walkerShirt = { value: shirt }
      shader.fragmentShader = 'uniform vec3 walkerShirt;\n' + shader.fragmentShader
    } else {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '')
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      if (vMapUv.x < 0.167 || (vMapUv.x > 0.333 && vMapUv.x < 0.5 && vMapUv.y > 0.20))
        diffuseColor.rgb = ${shirt ? 'walkerShirt' : 'vColor.rgb'} * (0.77 + diffuseColor.r * 0.4);`,
    )
  }
  return material
}

export function useHumans(count: number, crowd = false, female = false) {
  const { scene, animations: base } = useGLTF(female ? second : url, false, true)
  const { animations: fight } = useGLTF(fightUrl, false, true)
  const animations = useMemo(() => [...base, ...fight], [base, fight])
  const people = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const model = clone(scene)
        const mixer = new AnimationMixer(model)
        const shirt = new Color()
        const materials: MeshStandardMaterial[] = []
        model.traverse((part) => {
          if (!(part instanceof Mesh)) return
          part.castShadow = true
          part.frustumCulled = false
          if (crowd) {
            // Ultra shares one rig material and reads the outfit from here; WebGL gets a material per person.
            part.userData.walkerShirt = shirt
            const material = walkerMaterial(part.material, shirt)
            part.material = material
            if (!gpu.kit) materials.push(material)
          }
        })
        const clips = new Map(animations.map((clip) => [clip.name, mixer.clipAction(clip)]))
        // One-shot clips (punches, hits, the fall) stop on their last frame instead of looping.
        for (const [name, action] of clips) {
          if (name.endsWith('_Loop')) continue
          action.setLoop(LoopOnce, 1)
          action.clampWhenFinished = true
        }
        let active: AnimationAction | undefined
        return {
          model,
          hide() {
            model.visible = false
          },
          walk(x: number, z: number, yaw: number, scale: number, color: string, phase: number) {
            model.visible = true
            model.position.set(x, 0.07, z)
            model.rotation.y = yaw
            model.scale.setScalar(scale)
            shirt.set(color)
            const walk = clips.get('Walk_Loop')!
            if (!walk.isRunning()) walk.play()
            walk.time = phase * walk.getClip().duration
            mixer.update(0)
          },
          /** Cross-fades to `name`; `restart` replays it even if it is already the active clip (a second punch). */
          animate(name: string, dt: number, rate = 1, restart = false) {
            const next = clips.get(name)
            if (next && (next !== active || restart)) {
              active?.fadeOut(0.17)
              next.reset().fadeIn(0.17).play()
              active = next
            }
            mixer.update(Math.min(dt, 0.1) * rate)
          },
          dress(color: string) {
            shirt.set(color)
          },
          /** Snaps to one frame of a clip with no blending (e.g. the walk phase a crowd walker was drawn in). */
          pose(name: string, fraction: number) {
            const next = clips.get(name)
            if (!next) return
            mixer.stopAllAction()
            next.reset().play()
            next.time = fraction * next.getClip().duration
            active = next
            mixer.update(0)
          },
          /** Seconds into the active clip. */
          clipTime(): number {
            return active?.time ?? 0
          },
          dispose() {
            mixer.stopAllAction()
            active = undefined
            materials.forEach((m) => m.dispose())
          },
        }
      }),
    [scene, animations, count, crowd],
  )
  useDisposeOnUnmount(people, (list) => list.forEach((p) => p.dispose()))
  return people
}
