import { create } from 'zustand'
import { useCast } from './player/cast'

export type MenuTab = 'player' | 'settings' | 'manual'

const KEY = 'la-capital.fps'
const stored = (): boolean => {
  try {
    return globalThis.localStorage?.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** The menu holds everything that is not needed at every moment; the game stands still while it is open. */
export const useMenu = create<{ readonly open: boolean; readonly tab: MenuTab; /** Performance figures on screen. */ readonly fps: boolean }>(() => ({ open: false, tab: 'player', fps: stored() }))

export function openMenu(tab: MenuTab = useMenu.getState().tab): void {
  if (globalThis.document?.pointerLockElement) document.exitPointerLock()
  useMenu.setState({ open: true, tab })
}

export const closeMenu = (): void => useMenu.setState({ open: false })

export function showFps(fps: boolean): void {
  try {
    globalThis.localStorage?.setItem(KEY, fps ? '1' : '0')
  } catch {
    // Private mode: the choice just is not remembered.
  }
  useMenu.setState({ fps })
}

/** The menu or the character selector covers the game. */
export const paused = (): boolean => useMenu.getState().open || useCast.getState().open
