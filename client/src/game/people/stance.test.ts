import { readFileSync } from 'node:fs'
import { AnimationMixer, Vector3, type AnimationClip, type Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { expect, it } from 'vitest'
import { atEase } from './stance'

/** The shared skeleton and its clips, without the pictures (there is no browser here to decode them). */
async function library(): Promise<{ scene: Object3D; animations: AnimationClip[] }> {
  const file = readFileSync(new URL('../../../public/park/walker.glb', import.meta.url))
  const length = file.readUInt32LE(12)
  const doc = JSON.parse(file.toString('utf8', 20, 20 + length)) as { images?: unknown; textures?: unknown; materials: object[] }
  delete doc.images
  delete doc.textures
  doc.materials = doc.materials.map(() => ({}))
  const json = Buffer.from(JSON.stringify(doc).padEnd(length))
  const all = Buffer.concat([file.subarray(0, 20), json, file.subarray(20 + length)])
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  return loader.parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer, '')
}

it('people at ease stand upright with their feet flat under the hips, all through the clip', async () => {
  const { scene, animations } = await library()
  const idle = animations.find((c) => c.name === 'Idle_Loop')!
  const easy = atEase(idle, scene)
  const mixer = new AnimationMixer(scene)
  const at = (name: string): Vector3 => scene.getObjectByName('DEF-' + name)!.getWorldPosition(new Vector3())
  const action = mixer.clipAction(easy).play()
  for (const f of [0, 0.3, 0.77]) {
    action.time = f * easy.duration
    mixer.update(0)
    scene.updateMatrixWorld(true)
    for (const [side, out] of [['L', 1], ['R', -1]] as const) {
      const [ankle, toe, thigh, shin, hand] = [at('foot' + side), at('toe' + side), at('thigh' + side), at('shin' + side), at('hand' + side)]
      expect(ankle.x * out).toBeCloseTo(0.115, 2)
      expect(ankle.y).toBeCloseTo(0.104, 2)
      expect(toe.y).toBeLessThan(0.03)
      expect(toe.y).toBeGreaterThan(0)
      // Toes a little outwards, knees forwards and nearly straight.
      expect(Math.atan2((toe.x - ankle.x) * out, toe.z - ankle.z)).toBeCloseTo(0.16, 1)
      expect(thigh.clone().sub(shin).angleTo(shin.clone().sub(ankle))).toBeLessThan(0.4)
      expect(hand.x * out).toBeGreaterThan(0.2)
      expect(hand.x * out).toBeLessThan(0.33)
    }
  }
  expect(easy.duration).toBe(idle.duration)
})
