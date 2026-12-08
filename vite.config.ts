import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative assets let the same build work locally, on GitHub Pages, or on
  // a server that hosts the app at a sub-path. Hash routing needs no rewrites.
  base: './',
  plugins: [react()],
  server: {
    // Local development: run `npm run dev:api` alongside `npm run dev` and
    // the Vite dev server forwards API calls to the Node backend.
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
})
