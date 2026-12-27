import { useEffect, useState } from 'react'
import type { WorldIndex } from './types'
import { worldJson } from './worldSource'
import { loadRelief } from '../../world/relief'
import { uploadRelief } from './reliefWarp'

// OSM's stadium tag also covers other sports. Only these grounds have game models and approved labels.
const GAME_STADIUMS = new Set(['w462624889', 'w73878564', 'w80117689'])

export function useWorldIndex(enabled: boolean) {
  const [index, setIndex] = useState<WorldIndex | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    void Promise.all([worldJson<WorldIndex>('index.json', controller.signal), loadRelief()])
      .then(([i]) => {
        uploadRelief()
        if (!i.chunks.length || !i.chunkSize) throw new Error('Invalid city index')
        setIndex({ ...i, stadiums: i.stadiums.filter((s) => GAME_STADIUMS.has(s.id)) })
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [enabled])
  return { index, failed }
}

