import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 주소: https://sj70.github.io/maple-boss-party-optimizer/
  base: '/maple-boss-party-optimizer/',
  plugins: [react()],
})
