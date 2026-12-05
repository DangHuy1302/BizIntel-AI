import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwind()],
  publicDir: '../fixtures/synthetic',
  server: {
    host: '127.0.0.1',
    strictPort: true,
    proxy: { '/api': process.env.BIZINTEL_VITE_API || 'http://127.0.0.1:8000' },
  },
})
