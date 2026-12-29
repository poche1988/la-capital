import { DataTexture, RGBA_BPTC_Format, Texture } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { packable, swap } from './pack'

class Picture {
  readonly width: number
  readonly height: number
  constructor(width: number, height: number) {
    this.width = width
    this.height = height
  }
}
const arrived = (w: number, h: number): Texture => {
  const t = new Texture(new Picture(w, h) as never)
  t.needsUpdate = true
  return t
}

describe('packing textures', () => {
  beforeEach(() => void vi.stubGlobal('ImageBitmap', Picture))
  afterEach(() => void vi.unstubAllGlobals())

  it('takes pictures from files, and leaves the small, the uneven and the drawn ones', () => {
    expect(packable(arrived(1024, 512))).toBe(true)
    expect(packable(arrived(64, 64))).toBe(false)
    expect(packable(arrived(1026, 512))).toBe(false)
    expect(packable(new Texture(new Picture(512, 512) as never))).toBe(false)
    const data = new DataTexture(new Uint8Array(4 * 256 * 256), 256, 256)
    data.needsUpdate = true
    expect(packable(data)).toBe(false)
  })

  it('swaps one in place without touching those that share its picture', () => {
    const [t, other] = [arrived(256, 256), new Texture()]
    other.source = t.source
    const dropped = vi.fn()
    t.addEventListener('dispose', dropped)
    const { version } = t
    swap(t, [{ data: new Uint8Array(65536), width: 256, height: 256 }])
    expect(dropped).toHaveBeenCalledOnce()
    expect([t.format, t.flipY, t.generateMipmaps, t.version > version]).toEqual([RGBA_BPTC_Format, false, false, true])
    expect(other.image).toBeInstanceOf(Picture)
    expect(packable(t)).toBe(false)
  })
})
