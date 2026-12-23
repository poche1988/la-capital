/** One streaming window of samples, measured inside the builders, excluding queue time and network latency. */
export function createChunkTimings() {
  const recent: number[] = []
  return {
    record(ms: number) {
      if (Number.isFinite(ms) && ms >= 0) recent.push(ms)
      if (recent.length > 25) recent.shift()
    },
    average(): number | null {
      return recent.length ? recent.reduce((sum, v) => sum + v, 0) / recent.length : null
    },
  }
}

export const chunkTimings = createChunkTimings()
