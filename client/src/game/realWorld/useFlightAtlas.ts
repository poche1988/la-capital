import { useEffect, useState } from 'react'
import { SRGBColorSpace, TextureLoader, type Texture } from 'three'
import { fly } from '../fly/fly'

export interface Atlas {
  x0: number
  z0: number
  width: number
  depth: number
  size: number
  towers: number[]
  map: Texture
}

export function useFlightAtlas() {
  const [atlas, setAtlas] = useState<Atlas | null>(null)
  useEffect(() => {
    let active = true
    let loading = false
    let map: Texture | undefined
    const base = import.meta.env.BASE_URL + 'rosario-flight'
    const check = async () => {
      if (!fly.on) {
        if (map) {
          setAtlas(null)
          map.dispose()
          map = undefined
          loading = false
        }
        return
      }
      if (loading) return
      loading = true
      try {
        const response = await fetch(base + '.json')
        if (!response.ok) throw Error('Missing flight atlas')
        const data = await response.json()
        if (!active) return
        map = await new TextureLoader().loadAsync(base + '.png')
        if (!active) return map.dispose()
        map.colorSpace = SRGBColorSpace
        map.anisotropy = 4
        setAtlas({ ...data, map })
      } catch {
        loading = false
      }
    }
    const timer = window.setInterval(check, 1000)
    void check()
    return () => {
      active = false
      window.clearInterval(timer)
      map?.dispose()
    }
  }, [])
  return atlas
}

