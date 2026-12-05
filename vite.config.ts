import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// CSP ketat hanya untuk build produksi (dev server Vite butuh skrip inline untuk React Refresh).
const csp = (): Plugin => ({
  name: 'jayden-csp', apply: 'build',
  transformIndexHtml: html => html.replace('</title>', `</title>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: blob: jmedia:; media-src 'self' blob: jmedia:; font-src 'self' data: jmedia:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' jmedia:" />`)
})

export default defineConfig({
  plugins: [react(), csp()],
  base: './',
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5173, strictPort: true }
})
