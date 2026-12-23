import { create } from 'zustand'

export type QualityLevel = 'low' | 'medium' | 'high'

export interface QualitySettings {
  readonly shadows: boolean
  readonly shadowMapSize: number
  /** Upper bound for the render resolution scale (capped by the device pixel ratio). */
  readonly maxDpr: number
  readonly fogFar: number
  /** Chunk rings around the player. One ring already covers the low preset's fog distance. */
  readonly chunkRadius: number
  /** Post-processing: 'off' | 'grade' (bloom, vignette, colour grade) | 'full' (adds anti-aliasing and ambient occlusion). */
  readonly effects: 'off' | 'grade' | 'full'
}

export const QUALITY_PRESETS: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: { shadows: false, shadowMapSize: 1024, maxDpr: 0.75, fogFar: 160, chunkRadius: 1, effects: 'off' },
  medium: { shadows: true, shadowMapSize: 1536, maxDpr: 1, fogFar: 200, chunkRadius: 2, effects: 'grade' },
  high: { shadows: true, shadowMapSize: 2048, maxDpr: 2, fogFar: 320, chunkRadius: 2, effects: 'full' },
}

export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'medium', 'high']

const STORAGE_KEY = 'la-capital.quality'
/** Phones start on the light preset; desktops on the balanced one. The choice is remembered either way. */
const DEFAULT_LEVEL: QualityLevel = globalThis.matchMedia?.('(pointer: coarse)').matches ? 'low' : 'medium'

export function parseLevel(value: string | null | undefined): QualityLevel {
  return QUALITY_LEVELS.find((l) => l === value) ?? DEFAULT_LEVEL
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

export function useQualitySettings(): QualitySettings {
  return QUALITY_PRESETS[useQualityStore((s) => s.level)]
}
