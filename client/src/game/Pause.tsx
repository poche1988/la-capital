import { useStore } from '@react-three/fiber'
import { useEffect } from 'react'
import { setHushed } from './audio/sfx'
import { useMenu } from './menu'
import { useCast } from './player/cast'

/**
 * Stops the frame loop, and with it physics, people and traffic, while a menu covers the game. It switches the loop
 * itself off instead of using `setFrameloop`, which puts the clock back to zero and would move every passer-by.
 */
export function Pause() {
  const store = useStore()
  const menu = useMenu((s) => s.open)
  const cast = useCast((s) => s.open)
  const still = menu || cast
  useEffect(() => {
    if (!still) return
    store.getState().internal.active = false
    setHushed(true)
    return () => {
      const state = store.getState()
      state.internal.active = true
      // The time spent in the menu does not count.
      state.clock.oldTime = performance.now()
      setHushed(false)
      state.invalidate()
    }
  }, [still, store])
  return null
}
