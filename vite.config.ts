import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative assets let the same build work locally and on GitHub Pages
  // (or any static host / sub-path). Hash routing needs no server rewrites.
  base: './',
  plugins: [react()],
})
