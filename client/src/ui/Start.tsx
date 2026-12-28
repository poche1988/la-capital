import { lazy, Suspense, type ComponentType } from 'react'
import { gpu } from '../game/gpu/registry'
import { useCast } from '../game/player/cast'
import { ULTRA, useQualityStore } from '../game/quality/quality'
import { useCover } from './cover'
import { HeroSelect } from './HeroSelect'
import { LoadingCover } from './LoadingCover'

/**
 * Ultra needs a WebGPU adapter and the node-material chunk before the first material is built. If either is missing,
 * the game falls back to the High preset on WebGL. The game modules load afterwards because some of them build their
 * materials at import time.
 */
async function loadUltra(): Promise<void> {
  if (!ULTRA) return
  try {
    const adapter = await (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter()
    if (!adapter) throw new Error('No WebGPU adapter')
    gpu.kit = (await import('../game/gpu/ultra')).kit
  } catch (error) {
    console.warn('Ultra unavailable, using High:', error)
    useQualityStore.getState().setLevel('high')
  }
}

/** The loading screen gets on screen before the game's code takes the page over. A hidden tab draws no frames. */
const painted = (): Promise<unknown> =>
  Promise.race([new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))), new Promise((done) => window.setTimeout(done, 200))])

const Game = lazy(async (): Promise<{ default: ComponentType }> => {
  try {
    await painted()
    await loadUltra()
    return { default: (await import('../App')).App }
  } catch (error) {
    console.error('The game did not load:', error)
    useCover.setState({ phase: 'failed' })
    return { default: () => null }
  }
})

/** What shows first: the selector, light enough to stay smooth. The city starts building once somebody is chosen. */
export function Start() {
  const chosen = useCast((s) => s.chosen)
  return (
    <>
      {chosen && (
        <Suspense fallback={null}>
          <Game />
        </Suspense>
      )}
      {chosen && <LoadingCover />}
      <HeroSelect />
    </>
  )
}
