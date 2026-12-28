import { create } from 'zustand'

/** Kept apart from the game's code: the loading screen shows before any of it has arrived. */
interface Cover {
  readonly value: number
  readonly label: string
  readonly phase: 'loading' | 'fading' | 'gone' | 'failed'
}

export const useCover = create<Cover>(() => ({ value: 0.03, label: 'Preparando el juego…', phase: 'loading' }))
