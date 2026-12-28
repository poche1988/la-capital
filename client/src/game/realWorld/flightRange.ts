/** The detailed city stays local. Open the horizon only once the aerial layer is available. */
export const aerial = { ready: false }

export function flightRange(height: number) {
  const t = Math.min(1, Math.max(0, (height - 3) / 145))
  return 600 + 21400 * t * t * (3 - 2 * t)
}

// Notify only the aerial floor when a worker result actually mounts or leaves.
const ready = new Set<string>()
const listeners = new Set<() => void>()
let revision = 0
function notify() {
  revision++
  for (const listener of listeners) listener()
}
export function registerDetail(id: string) {
  ready.add(id)
  notify()
  return () => {
    ready.delete(id)
    notify()
  }
}
export const hasDetail = (id: string) => ready.has(id)
export const detailRevision = () => revision
export function subscribeDetail(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
