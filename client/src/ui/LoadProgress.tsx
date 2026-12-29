import { useEffect } from 'react'
import { DefaultLoadingManager } from 'three'
import { sectorBuilds } from '../game/realWorld/chunkBuilder'
import { streamed } from '../game/realWorld/RealWorld'
import { shaderGate } from '../game/ShaderGate'
import { playerRig } from '../game/player/rig'
import { worldToChunk } from '../world/geoProjection'
import { useCover } from './cover'
import { assetsReady, loadProgress } from './loading'

/** Never lock the player out: whatever is still missing keeps arriving behind the game after this long. */
const GIVE_UP_MS = 60_000
/** A frame slower than this is still uploading textures. */
const SLOW_FRAME_MS = 400

const files = { loaded: 0, total: 0 }
const { onProgress } = DefaultLoadingManager
DefaultLoadingManager.onProgress = (url, loaded, total) => {
  onProgress?.(url, loaded, total)
  files.loaded = loaded
  files.total = total
}

const run = { frames: 0, best: 0, started: 0 }

/** Tells the loading screen how the city is coming along, and lifts it when the first complete view is drawn. */
export function LoadProgress({ hasMap, hasSpawn }: { hasMap: boolean; hasSpawn: boolean }) {
  useEffect(() => {
    if (useCover.getState().phase !== 'loading') return
    run.started ||= performance.now()
    let request = 0
    let last = performance.now()
    let shown = 0
    const tick = (now: number) => {
      const here = worldToChunk(playerRig.position.x, playerRig.position.z)
      const sample = {
        hasMap, hasSpawn, arrived: streamed.cx === here.cx && streamed.cz === here.cz, filesLoaded: files.loaded, filesTotal: files.total,
        sectorsBuilt: sectorBuilds.done, sectorsAsked: sectorBuilds.asked, shadersReady: shaderGate.ready, shadersTotal: shaderGate.total, frames: run.frames,
      }
      shaderGate.assembled = assetsReady(sample)
      run.frames = shaderGate.assembled && shaderGate.drawn && now - last < SLOW_FRAME_MS ? run.frames + 1 : 0
      last = now
      const state = loadProgress(sample)
      run.best = Math.max(run.best, state.value)
      if (state.done || now - run.started > GIVE_UP_MS) {
        shaderGate.open = true
        useCover.setState({ value: 1, label: '¡Listo!', phase: 'fading' })
        return
      }
      if (now - shown > 150) {
        shown = now
        useCover.setState({ value: run.best, label: state.label })
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [hasMap, hasSpawn])
  return null
}
