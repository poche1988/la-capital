import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, type MeshStandardMaterial } from 'three'

// One tile for all actors. A short-scale grain breaks up broad skin highlights;
// mipmaps average it away as a character recedes.
function skinGrain() {
  const bytes = new Uint8Array(128*128*4)
  let seed = 183
  for (let i=0;i<bytes.length;i+=4) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0
    bytes[i] = seed >>> 24
    bytes[i+1] = 188 + ((seed >>> 16) & 63)
    bytes[i+2] = 0
    bytes[i+3] = 255
  }
  const map = new DataTexture(bytes,128,128)
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(12,12)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
const grain = skinGrain()
export function finishSkin(m: MeshStandardMaterial) {
  if (m.name !== 'Skin' && m.name !== 'Torso') return
  if (!m.normalMap && !m.bumpMap) {
    m.bumpMap = grain
    m.bumpScale = .0012
  }
  if (!m.roughnessMap) {
    m.roughnessMap = grain
    m.roughness = .64
  }
}
