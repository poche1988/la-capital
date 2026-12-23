import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A fresh source checkout streams Rosario without keeping a second copy of the published world on disk.
const localMap = existsSync(new URL('./public/world/index.json', import.meta.url))

export default defineConfig({
  plugins: [react()],
  server: { port: 5180, strictPort: true },
  define: {
    'import.meta.env.DEFAULT_WORLD_URL': JSON.stringify(localMap ? '' : 'https://poche1988.github.io/la-capital/world'),
  },
})
