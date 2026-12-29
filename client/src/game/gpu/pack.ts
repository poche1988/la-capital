import { CompressedTexture, RGBAFormat, RGBA_BPTC_Format, Source, SRGBColorSpace, UnsignedByteType, type CompressedTextureMipmap, type Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { compress } from './bc7'
import { startOver } from './frugal'

/**
 * On a laptop the graphics card lives in the same memory as everything else, and the pictures of the city took more
 * than half of what the game asks for. Each picture that arrives is packed on the card itself (bc7.ts) and swapped in
 * place, and the original is let go. The loading screen waits until none is left.
 */
export const packing = { left: 0 }

/** Mean squared error up to which a picture is swapped (39 dB). Beyond it, as with some normal maps, it stays whole. */
const FAITHFUL = 8.2
const SMALLEST = 256
/** Each one waits a whole frame for its answer, and at start frames are long. */
const TOGETHER = 12

/** Whether it is a picture that came from a file and will not change. */
export function packable(t: Texture): boolean {
  const { image } = t as { image?: { width?: number; height?: number } }
  const [w, h] = [image?.width ?? 0, image?.height ?? 0]
  const file = (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) || (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement)
  return file && t.format === RGBAFormat && t.type === UnsignedByteType && t.version > 0 && t.mipmaps!.length === 0 && Math.min(w, h) >= SMALLEST && w % 4 === 0 && h % 4 === 0
}

/** Turns `t` into a compressed texture without replacing the object, which is in many materials already. */
export function swap(t: Texture, levels: CompressedTextureMipmap[]): void {
  const { width, height } = levels[0]!
  t.dispose()
  // A new source: the old one may be shared with a texture that is not packed.
  t.source = new Source({ width, height })
  t.mipmaps = levels
  t.format = RGBA_BPTC_Format
  t.generateMipmaps = false
  // It was read as it lies on the card, already turned over.
  t.flipY = false
  ;(t as CompressedTexture & { isCompressedTexture: boolean }).isCompressedTexture = true
  t.needsUpdate = true
}

interface Internals {
  readonly backend: { readonly device: GPUDevice; get(t: Texture): { texture?: GPUTexture } }
  readonly _textures: { updateTexture(t: Texture, options?: object): unknown }
}

export function packTextures(renderer: WebGPURenderer): void {
  const { backend, _textures: textures } = renderer as unknown as Internals
  if (!backend?.device?.features.has('texture-compression-bc') || typeof textures?.updateTexture !== 'function') return
  const seen = new WeakSet<Texture>()
  /** How many textures still use each original. */
  const users = new Map<unknown, number>()
  const waiting: Texture[] = []
  let running = 0
  const next = async (): Promise<void> => {
    for (let t = waiting.shift(); t; t = waiting.shift()) {
      const picture: unknown = t.image
      const [version, whole] = [t.version, backend.get(t).texture]
      let done = false
      try {
        if (whole && packable(t)) {
          const { levels, error } = await compress(backend.device, whole, t.colorSpace === SRGBColorSpace)
          // Meanwhile it may have been thrown away or changed.
          if (error <= FAITHFUL && t.version === version && backend.get(t).texture === whole) {
            swap(t, levels)
            startOver()
            done = true
          }
        }
      } catch {
        // It stays as it is.
      }
      const left = (users.get(picture) ?? 1) - 1
      users.set(picture, done ? left : Infinity)
      if (done && left <= 0) {
        users.delete(picture)
        if (picture instanceof ImageBitmap) picture.close()
      }
      packing.left--
    }
    running--
  }
  const update = textures.updateTexture.bind(textures)
  textures.updateTexture = (t, options) => {
    const generation = update(t, options)
    if (!seen.has(t) && packable(t) && backend.get(t).texture) {
      seen.add(t)
      users.set(t.image, (users.get(t.image) ?? 0) + 1)
      waiting.push(t)
      packing.left++
      // After this frame, which still draws the original.
      if (running < TOGETHER) {
        running++
        setTimeout(() => void next())
      }
    }
    return generation
  }
}
