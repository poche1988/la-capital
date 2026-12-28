import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

// Shared linear pack. Red drives bump, green roughness and blue exposed metal.
export function galvanizedSteel() {
  const pixels = new Uint8Array(64*256*4)
  let seed = 724
  for (let i=0; i<pixels.length; i+=4) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0
    const grain = seed >>> 24
    const wear = grain > 238 ? 1 : 0
    pixels[i] = grain
    pixels[i+1] = 155 + (grain >> 2) + wear*35
    pixels[i+2] = 182 - wear*108
    pixels[i+3] = 255
  }
  const map = new DataTexture(pixels,64,256)
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(1,4)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
