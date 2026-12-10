import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const proxy = { '/api': { target: 'http://localhost:5000', changeOrigin: true } }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // host: true lets a phone on the same Wi-Fi open http://<your-pc-ip>:5173
  server: { host: true, proxy },
  // `npm run preview` has no /api otherwise, which made AI calls return index.html
  preview: { host: true, proxy },
})
