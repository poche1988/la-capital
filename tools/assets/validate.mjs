import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Licences we accept for redistribution inside the game. Anything else is rejected until reviewed by a human. */
export const ALLOWED_LICENSES = Object.freeze({
  'CC0-1.0': { attribution: false },
  MIT: { attribution: true },
  'Apache-2.0': { attribution: true },
  'CC-BY-4.0': { attribution: true },
})
export const CATEGORIES = Object.freeze(['texture', 'model', 'animation', 'audio', 'font', 'data'])

/** Pixel size of a PNG, Radiance HDR or JPEG file. */
export function imageSize(buf) {
  if (buf.toString('ascii', 0, 10) === '#?RADIANCE') {
    const match = buf.toString('ascii', 0, 4096).match(/^[+-]Y (\d+) [+-]X (\d+)\r?$/m)
    if (match) return { width: Number(match[2]), height: Number(match[1]) }
  }
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return undefined
      const marker = buf[i + 1]
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
      i += 2 + buf.readUInt16BE(i + 2)
    }
  }
  return undefined
}

/**
 * Checks a manifest against the rules in docs/ASSET_PIPELINE.md. `root` is the directory the `files` paths are relative to.
 * Pure apart from reading the listed files; returns a list of human-readable problems (empty = valid).
 */
export function validateManifest(manifest, root) {
  const problems = []
  const ids = new Set()
  if (!Array.isArray(manifest.assets)) return ['manifest.assets must be an array']
  for (const a of manifest.assets) {
    const at = `asset "${a.id ?? '?'}"`
    if (typeof a.id !== 'string' || !/^[a-z0-9][a-z0-9_]*$/.test(a.id)) problems.push(`${at}: id must be lower_snake_case`)
    else if (ids.has(a.id)) problems.push(`${at}: duplicate id`)
    else ids.add(a.id)
    if (typeof a.sourceUrl !== 'string' || !/^https:\/\//.test(a.sourceUrl)) problems.push(`${at}: sourceUrl must be an https URL`)
    if (!a.author) problems.push(`${at}: author is required`)
    const lic = ALLOWED_LICENSES[a.license]
    if (!lic) problems.push(`${at}: licence "${a.license}" is not on the allow-list`)
    else if (lic.attribution && !a.attribution) problems.push(`${at}: licence ${a.license} requires an attribution text`)
    if (!CATEGORIES.includes(a.category)) problems.push(`${at}: category must be one of ${CATEGORIES.join(', ')}`)
    if (!Array.isArray(a.files) || a.files.length === 0) problems.push(`${at}: files must list at least one path`)
    for (const f of a.files ?? []) {
      const path = resolve(root, f)
      if (!existsSync(path)) {
        problems.push(`${at}: missing file ${f}`)
        continue
      }
      const size = a.dimensions && imageSize(readFileSync(path))
      if (a.dimensions && (!size || size.width !== a.dimensions.width || size.height !== a.dimensions.height))
        problems.push(`${at}: ${f} is ${size ? `${size.width}x${size.height}` : 'not an image'}, manifest says ${a.dimensions.width}x${a.dimensions.height}`)
    }
    if (a.lods !== undefined && (!Array.isArray(a.lods) || a.lods.some((l) => typeof l.file !== 'string' || !(l.triangles >= 0)))) problems.push(`${at}: lods must be [{file, triangles}]`)
  }
  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
  const manifest = JSON.parse(readFileSync(resolve(repo, 'assets', 'manifest.json'), 'utf8'))
  const problems = validateManifest(manifest, resolve(repo, 'client', 'public'))
  for (const p of problems) console.error(`✗ ${p}`)
  console.log(problems.length ? `${problems.length} problem(s)` : `✓ ${manifest.assets.length} assets valid`)
  process.exit(problems.length ? 1 : 0)
}
