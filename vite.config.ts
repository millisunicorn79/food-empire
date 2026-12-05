import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const workspace = fileURLToPath(new URL('.', import.meta.url))
const cacheKey = createHash('sha256').update(workspace).digest('hex').slice(0, 12)

export default defineConfig({
  cacheDir: join(tmpdir(), `food-empire-vite-${cacheKey}`),
  server: { port: 5174, strictPort: true },
  optimizeDeps: { include: ['three', 'three/addons/utils/BufferGeometryUtils.js'] },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/three.core.js')) return 'three-core'
        },
      },
    },
  },
})
