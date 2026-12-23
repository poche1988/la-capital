import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { imageSize, validateManifest } from './validate.mjs'

test('reads the Radiance resolution in Y then X order', () => {
  const header = '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n'
  assert.deepEqual(imageSize(Buffer.from(header + '-Y 512 +X 1024\n')), { width: 1024, height: 512 })
  assert.equal(imageSize(Buffer.from(header)), undefined)
})

const png = (w, h) => {
  const b = Buffer.alloc(32)
  b.writeUInt32BE(0x89504e47, 0)
  b.writeUInt32BE(w, 16)
  b.writeUInt32BE(h, 20)
  return b
}
const good = { id: 'brick', sourceUrl: 'https://polyhaven.com/a/brick', author: 'Poly Haven', license: 'CC0-1.0', category: 'texture', files: ['t.png'], dimensions: { width: 8, height: 4 } }
const root = mkdtempSync(join(tmpdir(), 'assets-'))
writeFileSync(join(root, 't.png'), png(8, 4))

test('accepts a complete CC0 asset', () => assert.deepEqual(validateManifest({ assets: [good] }, root), []))
test('rejects unknown licences, duplicates and missing files', () => {
  const p = validateManifest({ assets: [good, good, { ...good, id: 'b', license: 'GPL-3.0', files: ['nope.png'] }] }, root).join('\n')
  assert.match(p, /duplicate id/)
  assert.match(p, /not on the allow-list/)
  assert.match(p, /missing file nope.png/)
})
test('requires attribution for MIT/CC-BY and checks dimensions', () => {
  assert.match(validateManifest({ assets: [{ ...good, license: 'MIT' }] }, root).join(), /attribution/)
  assert.match(validateManifest({ assets: [{ ...good, dimensions: { width: 9, height: 4 } }] }, root).join(), /is 8x4/)
})
