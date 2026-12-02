/// <reference types="vitest/config" />
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = import.meta.dirname

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5179,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4179,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        core: resolve(root, 'core/index.html'),
        sprint: resolve(root, 'src/sports/sprint/dev/index.html'),
        boxing: resolve(root, 'src/sports/boxing/dev/index.html'),
        swordplay: resolve(root, 'src/sports/swordplay/index.html'),
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
