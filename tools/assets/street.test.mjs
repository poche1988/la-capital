import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const data = readFileSync(new URL('../../client/public/models/street.glb', import.meta.url))
const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))

test('the street kit keeps named local geometry, vertex colours and Meshopt compression', () => {
  assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'))
  assert.equal(gltf.nodes.length, 16)
  for (const node of gltf.nodes) {
    assert.ok(!node.matrix && !node.translation && !node.rotation && !node.scale)
    const mesh = gltf.meshes[node.mesh]
    assert.equal(mesh.primitives.length, 1)
    assert.ok('COLOR_0' in mesh.primitives[0].attributes, node.name)
  }
})
