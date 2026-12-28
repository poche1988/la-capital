import { afterEach, expect, it, vi } from 'vitest'
import { dropWarmChunks, warmWorld, worldJson } from './worldSource'

afterEach(() => vi.unstubAllGlobals())
const server = (...ok: boolean[]) => {
  const fetch = vi.fn(async () => ({ ok: ok.shift() ?? true, status: 500, json: async () => ({ hi: 1 }) }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

it('hands over what was downloaded early, once', async () => {
  const fetch = server()
  await warmWorld('a.json')
  expect(await worldJson('a.json')).toEqual({ hi: 1 })
  expect(fetch).toHaveBeenCalledTimes(1)
  await worldJson('a.json')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('tries again when the early download failed', async () => {
  const fetch = server(false)
  const early = warmWorld('b.json')
  expect(await worldJson('b.json')).toEqual({ hi: 1 })
  await expect(early).rejects.toThrow()
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('forgets the sectors of another place', async () => {
  const fetch = server()
  await Promise.all([warmWorld('chunks/1_1.json'), warmWorld('chunks/2_2.json')])
  dropWarmChunks(['chunks/2_2.json'])
  await worldJson('chunks/1_1.json')
  await worldJson('chunks/2_2.json')
  expect(fetch).toHaveBeenCalledTimes(3)
})
