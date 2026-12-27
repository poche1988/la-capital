import { useEffect, useRef, useState } from 'react'
import { DefaultLoadingManager } from 'three'
import { sectorBuilds } from '../game/realWorld/chunkBuilder'
import { streamed } from '../game/realWorld/RealWorld'
import { playerRig } from '../game/player/rig'
import { worldToChunk } from '../world/geoProjection'
import { assetsReady, loadProgress } from './loading'

/** Never lock the player out: whatever is still missing keeps arriving behind the game after this long. */
const GIVE_UP_MS = 60_000
const FADE_MS = 600
/** A frame slower than this is still compiling shaders or uploading textures. */
const SLOW_FRAME_MS = 400

const files = { loaded: 0, total: 0 }
const { onProgress } = DefaultLoadingManager
DefaultLoadingManager.onProgress = (url, loaded, total) => {
  onProgress?.(url, loaded, total)
  files.loaded = loaded
  files.total = total
}

/** Covers the game until its first complete view is on screen. */
export function LoadingScreen({ hasMap, hasSpawn }: { hasMap: boolean; hasSpawn: boolean }) {
  const [view, setView] = useState({ value: 0.05, label: 'Desplegando el mapa de Rosario…' })
  const [phase, setPhase] = useState<'loading' | 'fading' | 'gone'>('loading')
  const progress = useRef({ frames: 0, best: 0, started: 0 })

  useEffect(() => {
    if (phase !== 'loading') return
    const p = progress.current
    p.started ||= performance.now()
    let request = 0
    let last = performance.now()
    let shown = 0
    const tick = (now: number) => {
      const here = worldToChunk(playerRig.position.x, playerRig.position.z)
      const sample = {
        hasMap, hasSpawn, arrived: streamed.cx === here.cx && streamed.cz === here.cz, filesLoaded: files.loaded, filesTotal: files.total,
        sectorsBuilt: sectorBuilds.done, sectorsAsked: sectorBuilds.asked, frames: p.frames,
      }
      p.frames = assetsReady(sample) && now - last < SLOW_FRAME_MS ? p.frames + 1 : 0
      last = now
      const state = loadProgress(sample)
      p.best = Math.max(p.best, state.value)
      if (state.done || now - p.started > GIVE_UP_MS) {
        setView({ value: 1, label: '¡Listo!' })
        setPhase('fading')
        return
      }
      if (now - shown > 150) {
        shown = now
        setView({ value: p.best, label: state.label })
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [hasMap, hasSpawn, phase])

  useEffect(() => {
    if (phase !== 'fading') return
    const timer = window.setTimeout(() => setPhase('gone'), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [phase])

  if (phase === 'gone') return null
  const percent = Math.round(view.value * 100)
  return (
    <div className={'boot' + (phase === 'fading' ? ' boot-out' : '')} role="status">
      <strong>La Capital</strong>
      <div className="boot-bar" role="progressbar" aria-label="Carga del juego" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <i style={{ transform: `scaleX(${view.value})` }} />
      </div>
      <span>{view.label}</span>
    </div>
  )
}
