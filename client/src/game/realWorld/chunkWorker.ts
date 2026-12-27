/// <reference lib="webworker" />
import { buildChunk, transferables, type BuildOptions } from './chunkBuild'
import { setRelief, type Relief } from '../../world/relief'
import type { ChunkData } from './types'

/** Builds chunk meshes off the main thread. Message in: { id, chunk, opts }; out: { id, built } (buffers transferred). */
self.onmessage = (e: MessageEvent<{ id: number; chunk: ChunkData; opts: BuildOptions } | { relief: Relief }>) => {
  if ('relief' in e.data) {
    setRelief(e.data.relief)
    return
  }
  const { id, chunk, opts } = e.data
  try {
    const start = performance.now()
    const built = buildChunk(chunk, opts)
    const buildMs = performance.now() - start
    ;(self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, built, buildMs }, transferables(built))
  } catch (err) {
    ;(self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, error: String(err) })
  }
}
