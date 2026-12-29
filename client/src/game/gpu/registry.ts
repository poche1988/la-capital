import type { ComponentType } from 'react'
import type { DataTexture, MeshStandardMaterial, Object3D, Texture, Vector3 } from 'three'

/**
 * The Ultra preset renders with three's WebGPU renderer and node (TSL) post-processing. That code lives in a separate
 * chunk (`gpu/ultra.ts`), loaded only when Ultra is chosen. Once loaded, it fills `gpu.kit` with node-material versions
 * of the shaders that the WebGL path patches through `onBeforeCompile`. The factories check `gpu.kit` before building
 * their WebGL material.
 */
export interface GpuSky {
  readonly object: Object3D
  /** `overcast` greys the sky and thickens the clouds (0…1); `flash` is lightning. */
  update(sunDir: Vector3, rayleigh: number, camera: Vector3, overcast: number, flash: number): void
}

export interface TriplanarTextures {
  readonly diff: Texture
  readonly nor: Texture
  readonly rough: Texture
}

export interface FacadeInputs {
  readonly signs: Texture
  readonly signTexels: number
  readonly finishes: Readonly<Record<'fPlD' | 'fPlN' | 'fBrD' | 'fBrN' | 'fCoD' | 'fCoN', Texture>>
}

export interface GpuKit {
  /** R3F `gl` factory: an initialised WebGPURenderer. */
  createRenderer(props: Record<string, unknown>): Promise<unknown>
  /** SSGI + SSR + temporal upscaling + bloom pipeline; it takes over the frame. */
  Effects: ComponentType
  sky(): GpuSky
  triplanar(o: { tileSize: number; brightness: number; normalStrength: number; roughness: number; vertexColors: boolean; reflect: number; flood: number; level: boolean; matte: boolean }, t: TriplanarTextures): MeshStandardMaterial
  water(park: boolean, base: MeshStandardMaterial, level: boolean): MeshStandardMaterial
  facade(base: MeshStandardMaterial, inputs: FacadeInputs): MeshStandardMaterial
  /** A neighbour: one figure, or a crowd that takes its poses from a texture (people/crowd.ts). */
  citizen(base: MeshStandardMaterial, poses: DataTexture | null): MeshStandardMaterial
}

export const gpu: { kit: GpuKit | null } = { kit: null }
