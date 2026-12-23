import { create } from 'zustand'
import { chunkTimings } from './chunkTimings'

interface StatsState {
  readonly fps: number
  readonly drawCalls: number
  readonly triangles: number
  readonly chunkMs: number | null
  readonly update: (fps: number, drawCalls: number, triangles: number) => void
}

export const useStatsStore = create<StatsState>((set) => ({
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  chunkMs: null,
  update: (fps, drawCalls, triangles) => set({ fps, drawCalls, triangles, chunkMs: chunkTimings.average() }),
}))
