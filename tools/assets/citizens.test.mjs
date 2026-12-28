import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { MeshoptDecoder } from '../../client/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'

const looks = readFileSync(new URL('../../client/src/game/people/looks.ts', import.meta.url), 'utf8')
const names = [...looks.matchAll(/\{ id: '(\w+)'/g)].map((m) => m[1])
await MeshoptDecoder.ready

function open(name) {
  const path = new URL(`../../client/public/people/${name}.glb`, import.meta.url)
  const data = readFileSync(path)
  const json = data.readUInt32LE(12)
  const doc = JSON.parse(data.toString('utf8', 20, 20 + json))
  const floats = (index) => {
    const a = doc.accessors[index]
    const c = doc.bufferViews[a.bufferView].extensions.EXT_meshopt_compression
    const from = 28 + json + (c.byteOffset ?? 0)
    const out = Buffer.alloc(c.count * c.byteStride)
    MeshoptDecoder.decodeGltfBuffer(out, c.count, c.byteStride, data.subarray(from, from + c.byteLength), c.mode, c.filter)
    return Array.from({ length: a.count * 16 }, (_, i) => out.readFloatLE((a.byteOffset ?? 0) + i * 4))
  }
  const [skin] = doc.skins
  return { doc, size: statSync(path).size, joints: skin.joints.map((j) => doc.nodes[j].name), binds: floats(skin.inverseBindMatrices) }
}

const first = open(names[0])

test('there are neighbours of every kind', () => assert.ok(names.length >= 12))

for (const name of names) {
  test(`${name} stands on the shared skeleton, with three levels of detail and one material`, () => {
    const { doc, size, joints, binds } = open(name)
    // The crowd plays one pose texture on everybody: same bones, same order, same rest pose.
    assert.equal(doc.skins.length, 1)
    assert.deepEqual(joints, first.joints)
    const off = Math.max(...binds.map((v, i) => Math.abs(v - first.binds[i])))
    assert.ok(off < 1e-3, `rest pose differs by ${off}`)
    assert.equal(doc.materials.length, 1)
    const most = { Near: 16000, Far: 3200, Tiny: 700 }
    for (const [part, limit] of Object.entries(most)) {
      const node = doc.nodes.find((n) => n.name === part)
      assert.ok(node?.mesh !== undefined, part)
      const [p, ...rest] = doc.meshes[node.mesh].primitives
      assert.equal(rest.length, 0)
      for (const a of ['JOINTS_0', 'WEIGHTS_0', 'COLOR_0', 'TEXCOORD_0', 'NORMAL']) assert.ok(a in p.attributes, `${part} ${a}`)
      assert.ok(doc.accessors[p.indices].count / 3 < limit, part)
    }
    assert.ok(size < 7e5, String(size))
  })
}
