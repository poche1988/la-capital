import type { ChunkData } from './types'

/** A road can cross many tiles. Only walk the portion owned by the spawning tile. */
export function localSidewalk(chunk: Pick<ChunkData,'cx'|'cz'>, clear: (x:number,z:number)=>boolean) {
  return (x:number,z:number) => Math.floor(x/250) === chunk.cx && Math.floor(z/250) === chunk.cz && clear(x,z)
}

/** Keep a tile's people and their routes when adjacent tiles stream in or out. */
export function stablePopulation<T>() {
  const cache = new WeakMap<ChunkData, T[]>()
  return (chunk: ChunkData, build: () => T[]) => {
    let people = cache.get(chunk)
    if (!people) {
      people = build()
      cache.set(chunk, people)
    }
    return people
  }
}
