/** What start-up is waiting for, sampled a few times a second. Pure so it can be tested without a renderer. */
export interface LoadSample {
  readonly hasMap: boolean
  readonly hasSpawn: boolean
  /** The sectors around the starting place have been downloaded and sent to build. */
  readonly arrived: boolean
  /** Files requested through three's loading manager. */
  readonly filesLoaded: number
  readonly filesTotal: number
  /** City sectors sent to and returned by the workers. */
  readonly sectorsBuilt: number
  readonly sectorsAsked: number
  /** GPU programs compiled so far. */
  readonly shadersReady: number
  readonly shadersTotal: number
  /** Consecutive smooth-enough frames since everything above settled. */
  readonly frames: number
}

/** The scene must draw this many frames after settling: the first ones upload the textures. */
export const SETTLED_FRAMES = 8

const share = (done: number, total: number): number => (total > 0 ? Math.min(1, done / total) : 0)

export function assetsReady(s: LoadSample): boolean {
  return s.hasMap && s.hasSpawn && s.arrived && s.sectorsAsked > 0 && s.sectorsBuilt >= s.sectorsAsked && s.filesLoaded >= s.filesTotal
}

export function loadProgress(s: LoadSample): { value: number; label: string; done: boolean } {
  if (!s.hasMap) return { value: 0.05, label: 'Desplegando el mapa de Rosario…', done: false }
  if (!s.hasSpawn) return { value: 0.12, label: 'Buscando tu esquina…', done: false }
  const work = 0.15 + 0.3 * share(s.filesLoaded, s.filesTotal) + 0.3 * share(s.sectorsBuilt, s.sectorsAsked)
  if (!assetsReady(s)) return { value: work, label: s.filesLoaded < s.filesTotal ? 'Plantando árboles y pintando fachadas…' : 'Levantando la ciudad…', done: false }
  return { value: 0.75 + 0.15 * share(s.shadersReady, s.shadersTotal) + 0.1 * share(s.frames, SETTLED_FRAMES), label: 'Encendiendo las luces…', done: s.frames >= SETTLED_FRAMES }
}
