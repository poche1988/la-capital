/** All city layers use the same origin. Local builds can also point at a separately published map. */
const root = (import.meta.env.VITE_WORLD_URL || import.meta.env.DEFAULT_WORLD_URL || `${import.meta.env.BASE_URL}world`).replace(/\/+$/, '')

/** Downloaded while the player was still choosing, waiting for the game to ask. Each is handed over once. */
const early = new Map<string, Promise<unknown>>()

export function warmWorld<T>(path: string): Promise<T> {
  let p = early.get(path)
  if (!p) {
    p = download<T>(path)
    early.set(path, p)
    p.catch(() => early.delete(path))
  }
  return p as Promise<T>
}

/** Forget the sectors of a place that is no longer the chosen one. */
export function dropWarmChunks(keep: readonly string[]): void {
  for (const path of early.keys()) if (path.startsWith('chunks/') && !keep.includes(path)) early.delete(path)
}

export function worldJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const ready = early.get(path)
  early.delete(path)
  // A warm-up that failed doesn't count as the game's own attempt.
  return ready ? (ready as Promise<T>).catch(() => download<T>(path, signal)) : download<T>(path, signal)
}

async function download<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${root}/${path}`, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    // Chunk data only lives in the in-memory LRU during a session.
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`World ${path}: HTTP ${response.status}`)
  return response.json() as Promise<T>
}
