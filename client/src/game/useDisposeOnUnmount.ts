import { useEffect, useRef } from 'react'

const pending = new Map<unknown, number>()

/**
 * Disposes a memoised GPU resource (material, geometry, texture, render pipeline) when its component unmounts or the
 * value changes. React's StrictMode unmounts and remounts every component once in development while keeping memoised
 * values, so disposal waits a tick and is cancelled if the same value mounts again. WebGL quietly recompiles a disposed
 * material, but WebGPU does not bring a disposed node material back, so without this the object would stop drawing.
 */
export function useDisposeOnUnmount<T>(value: T, dispose: (value: T) => void): void {
  const release = useRef(dispose)
  useEffect(() => {
    release.current = dispose
  })
  useEffect(() => {
    const timer = pending.get(value)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      pending.delete(value)
    }
    return () => {
      pending.set(
        value,
        window.setTimeout(() => {
          pending.delete(value)
          release.current(value)
        }, 0),
      )
    }
  }, [value])
}
