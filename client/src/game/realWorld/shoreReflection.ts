import { Color, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, Scene, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three'
import { reflection } from './water'

// Reflect only shore geometry. Share the instance buffers and skip the city, sky, actors and terrain.
export function shoreReflection(source: Group, trees: readonly InstancedMesh[] = []) {
  const scene = new Scene()
  const group = new Group()
  group.scale.y = -1
  group.position.y = 2 * .042
  const sky = new HemisphereLight(0x716557, 0xfff4df, 2)
  scene.add(group, sky)
  const pairs: [InstancedMesh, InstancedMesh][] = []
  for (const obj of [...source.children, ...trees]) {
    if (!(obj instanceof Mesh) || !(obj.userData.shore || trees.includes(obj as InstancedMesh))) continue
    if (obj instanceof InstancedMesh) {
      const proxy = new InstancedMesh(obj.geometry, obj.material, 0)
      proxy.instanceMatrix = obj.instanceMatrix
      proxy.frustumCulled = false
      pairs.push([obj, proxy])
      group.add(proxy)
    } else group.add(new Mesh(obj.geometry, obj.material))
  }
  const target = new WebGLRenderTarget(448, 252)
  const color = new Color()
  const matrix = new Matrix4()
  let last = -1
  return {
    draw(gl: WebGLRenderer, camera: Camera, world: Scene, time: number) {
      const p = camera.position
      if (Math.hypot(p.x + 2565, p.z - 1010) > 305) {
        reflection.enabled.value = false
        return
      }
      if (time - last < .05) return
      camera.updateMatrixWorld()
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      if (reflection.enabled.value && matrix.equals(reflection.projection.value) && time - last < .45) return
      last = time
      for (const [src, dst] of pairs) {
        dst.count = src.count
        dst.visible = src.visible
        dst.instanceColor = src.instanceColor
      }
      scene.fog = world.fog
      sky.intensity = world.environmentIntensity * 4.8
      const previous = gl.getRenderTarget()
      const alpha = gl.getClearAlpha()
      gl.getClearColor(color)
      try {
        gl.setRenderTarget(target)
        gl.setClearColor(0, 0)
        gl.clear()
        gl.render(scene, camera)
        reflection.projection.value.copy(matrix)
        reflection.map.value = target.texture
        reflection.enabled.value = true
      } finally {
        gl.setRenderTarget(previous)
        gl.setClearColor(color, alpha)
      }
    },
    dispose() {
      reflection.enabled.value = false
      reflection.map.value = null
      target.dispose()
      for (const [, proxy] of pairs) proxy.dispose()
    },
  }
}
