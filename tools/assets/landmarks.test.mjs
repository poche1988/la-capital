import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { test } from 'node:test'

const dir = new URL('../../client/public/landmarks/', import.meta.url)
const rules = JSON.parse(readFileSync(new URL('../../client/src/game/realWorld/landmarks.json', import.meta.url)))
const source = readFileSync(new URL('../../client/src/game/realWorld/landmarkMaterials.ts', import.meta.url), 'utf8')
const read = (name) => {
  const data = readFileSync(new URL(name, dir))
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
}
const files = readdirSync(dir)

test('every model is listed and nothing is left over', () => {
  assert.deepEqual(files.sort(), rules.landmarks.map((l) => l.id + '.glb').sort())
})

test('models only use materials the client knows', () => {
  for (const f of files)
    for (const n of read(f).nodes) {
      if (!n.name || n.name === 'hit') continue
      const [, material] = /^[AD]_([a-z]+)$/.exec(n.name) ?? []
      assert.ok(material, `${f}: ${n.name}`)
      assert.ok(new RegExp(`(^|\\W)${material}(:|')`, 'm').test(source), `${f}: ${material}`)
    }
})

test('models stay light: compressed, no textures, a bounded budget', () => {
  let total = 0
  for (const f of files) {
    const g = read(f)
    assert.ok(g.extensionsUsed?.includes('EXT_meshopt_compression') || g.extensionsUsed?.includes('KHR_meshopt_compression'), f)
    assert.equal(g.images, undefined, f)
    const size = statSync(new URL(f, dir)).size
    assert.ok(size < 3.5e6, `${f}: ${size}`)
    total += size
    const far = g.nodes.filter((n) => n.name?.startsWith('A_') && n.mesh !== undefined).flatMap((n) => g.meshes[n.mesh].primitives).reduce((n, p) => n + g.accessors[p.indices].count / 3, 0)
    assert.ok(far < 70000, `${f}: ${far} triangles from afar`)
  }
  assert.ok(total < 40e6, String(total))
})
