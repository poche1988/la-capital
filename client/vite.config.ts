import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// A fresh source checkout streams Rosario without keeping a second copy of the published world on disk.
const localMap = existsSync(new URL('./public/world/index.json', import.meta.url))

/** The game's code downloads while the player is choosing, and only runs once they press Jugar. */
const preloadGame: Plugin = {
  name: 'preload-game',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle, chunk: entry }) {
      if (!bundle) return
      const files = new Set<string>()
      const add = (file: string): void => {
        const chunk = bundle[file]
        if (chunk?.type !== 'chunk' || files.has(file) || file === entry?.fileName) return
        files.add(file)
        chunk.imports.forEach(add)
      }
      const game = Object.values(bundle).find((c) => c.type === 'chunk' && c.isDynamicEntry && c.name === 'App')
      if (!game) throw new Error('The game chunk is gone: update preloadGame')
      add(game.fileName)
      return [...files].map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: './' + file }, injectTo: 'head' as const }))
    },
  },
}

export default defineConfig({
  plugins: [react(), preloadGame],
  server: { port: 5180, strictPort: true },
  define: {
    'import.meta.env.DEFAULT_WORLD_URL': JSON.stringify(localMap ? '' : 'https://poche1988.github.io/la-capital/world'),
  },
})
