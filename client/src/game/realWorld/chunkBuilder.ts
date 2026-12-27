import { chunkTimings } from '../stats/chunkTimings'
import { buildChunk, type BuildOptions, type BuiltChunk } from './chunkBuild'
import { relief } from '../../world/relief'
import type { ChunkData } from './types'

/**
 * Main-thread side of the chunk worker pool. Falls back to building synchronously where workers are unavailable
 * (tests, very old browsers).
 */
const POOL_SIZE = Math.max(1, Math.min(3, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1))

type Pending = { resolve: (b: BuiltChunk) => void; reject: (e: Error) => void }
let workers: Worker[] | null = null
const pending = new Map<number, Pending>()
let nextId = 1
let nextWorker = 0

/** Running totals for the loading screen. */
export const sectorBuilds = { asked: 0, done: 0 }

function pool(): Worker[] | null {
  if (workers) return workers
  if (typeof Worker === 'undefined') return null
  workers = Array.from({ length: POOL_SIZE }, () => {
    const w = new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<{ id: number; built?: BuiltChunk; buildMs?: number; error?: string }>) => {
      const p = pending.get(e.data.id)
      pending.delete(e.data.id)
      if (!p) return
      if (e.data.buildMs !== undefined) chunkTimings.record(e.data.buildMs)
      if (e.data.built) p.resolve(e.data.built)
      else p.reject(new Error(e.data.error ?? 'chunk build failed'))
    }
    if (relief()) w.postMessage({ relief: relief() })
    return w
  })
  return workers
}

export function requestChunkBuild(chunk: ChunkData, opts: BuildOptions): Promise<BuiltChunk> {
  sectorBuilds.asked++
  return dispatch(chunk, opts).finally(() => sectorBuilds.done++)
}

function dispatch(chunk: ChunkData, opts: BuildOptions): Promise<BuiltChunk> {
  const ws = pool()
  if (!ws) {
    const start = performance.now()
    const built = buildChunk(chunk, opts)
    chunkTimings.record(performance.now() - start)
    return Promise.resolve(built)
  }
  const id = nextId++
  const worker = ws[nextWorker++ % ws.length]
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker?.postMessage({ id, chunk, opts })
  })
}
