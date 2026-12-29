import { create } from 'zustand'

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra'

export interface QualitySettings {
  readonly shadows: boolean
  readonly shadowMapSize: number
  /** Upper bound for the render resolution scale (capped by the device pixel ratio). */
  readonly maxDpr: number
  readonly fogFar: number
  /** Chunk rings around the player. One ring already covers the low preset's fog distance. */
  readonly chunkRadius: number
  /** WebGL: grade uses half-resolution contact shading and low SMAA, full uses full-resolution AO and high SMAA. */
  readonly effects: 'off' | 'grade' | 'full'
  /** Ultra swaps the WebGL renderer for WebGPU with node post-processing (global illumination, reflections, temporal upscaling). */
  readonly renderer: 'webgl' | 'webgpu'
}

export const QUALITY_PRESETS: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: { shadows: false, shadowMapSize: 1024, maxDpr: 0.75, fogFar: 160, chunkRadius: 1, effects: 'off', renderer: 'webgl' },
  medium: { shadows: true, shadowMapSize: 1536, maxDpr: 1, fogFar: 200, chunkRadius: 2, effects: 'grade', renderer: 'webgl' },
  high: { shadows: true, shadowMapSize: 2048, maxDpr: 2, fogFar: 320, chunkRadius: 2, effects: 'full', renderer: 'webgl' },
  ultra: { shadows: true, shadowMapSize: 2048, maxDpr: 1, fogFar: 320, chunkRadius: 2, effects: 'full', renderer: 'webgpu' },
}

/** Browsers with WebGPU (desktop Chrome and Edge, Safari 26) can pick Ultra; elsewhere it is hidden and falls back. */
export const WEBGPU_SUPPORTED = typeof navigator !== 'undefined' && 'gpu' in navigator

export const QUALITY_LEVELS: readonly QualityLevel[] = WEBGPU_SUPPORTED ? ['low', 'medium', 'high', 'ultra'] : ['low', 'medium', 'high']

const STORAGE_KEY = 'la-capital.quality'
/** Phones start on the light preset; desktops on the balanced one. The choice is remembered either way. */
const DEFAULT_LEVEL: QualityLevel = globalThis.matchMedia?.('(pointer: coarse)').matches ? 'low' : 'medium'

export function parseLevel(value: string | null | undefined, levels: readonly QualityLevel[] = QUALITY_LEVELS): QualityLevel {
  return levels.find((l) => l === value) ?? DEFAULT_LEVEL
}

function readStoredLevel(): QualityLevel {
  try {
    return parseLevel(globalThis.localStorage?.getItem(STORAGE_KEY))
  } catch {
    return DEFAULT_LEVEL
  }
}

function storeLevel(level: QualityLevel): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, level)
  } catch {
    // Storage may be unavailable (private mode); the preference simply isn't remembered.
  }
}

interface QualityState {
  readonly level: QualityLevel
  readonly setLevel: (level: QualityLevel) => void
}

export const useQualityStore = create<QualityState>((set) => ({
  level: readStoredLevel(),
  setLevel: (level) => {
    storeLevel(level)
    set({ level })
  },
}))

/** Ultra was chosen last time; main.tsx then tries to start WebGPU (switching to or from Ultra reloads the page). */
export const ULTRA = QUALITY_PRESETS[readStoredLevel()].renderer === 'webgpu'

export function useQualitySettings(): QualitySettings {
  return QUALITY_PRESETS[useQualityStore((s) => s.level)]
}
