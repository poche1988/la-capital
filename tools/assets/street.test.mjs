import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const data = readFileSync(new URL('../../client/public/models/street.glb', import.meta.url))
const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
const bounds = Object.fromEntries(gltf.nodes.map(node => {
  const primitive = gltf.meshes[node.mesh].primitives[0]
  return [node.name, gltf.accessors[primitive.attributes.POSITION]]
}))

test('the street kit keeps named local geometry, vertex colours and Meshopt compression', () => {
  assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'))
  assert.equal(gltf.nodes.length, 22)
  for (const node of gltf.nodes) {
    assert.ok(!node.matrix && !node.translation && !node.rotation && !node.scale)
    const mesh = gltf.meshes[node.mesh]
    assert.equal(mesh.primitives.length, 1)
    // gltfpack removes constant white from the shell and tail light, both tinted in CarModel.
    if (!['Litoral', 'Rear'].includes(node.name)) {
      assert.ok('COLOR_0' in mesh.primitives[0].attributes, node.name)
    }
  }
})

test('car body runs along Z and the wheel pivot stays centred', () => {
  assert.ok(bounds.Litoral.max[1] < 1.5 && bounds.Litoral.min[1] > 0)
  assert.ok(bounds.Litoral.min[2] < -2 && bounds.Litoral.max[2] > 2)
  assert.ok(Math.abs(bounds.Alloy.min[1] + 0.32) < 0.003)
  assert.ok(Math.abs(bounds.Alloy.max[1] - 0.32) < 0.003)
})
