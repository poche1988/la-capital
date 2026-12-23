/** All city layers use the same origin. Local builds can also point at a separately published map. */
const root = (import.meta.env.VITE_WORLD_URL || import.meta.env.DEFAULT_WORLD_URL || `${import.meta.env.BASE_URL}world`).replace(/\/+$/, '')

export async function worldJson<T>(path: string, signal?: AbortSignal): Promise<T> {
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
