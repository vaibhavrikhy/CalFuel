import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const cspFor = (supabaseUrl?: string, apiUrl = 'http://localhost:8080') => [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob:",
  `connect-src 'self' ${new URL(apiUrl).origin}${supabaseUrl ? ` ${new URL(supabaseUrl).origin}` : ''}`,
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

const csp = (policy: string): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
})

const demoEntry = (): Plugin => ({
  name: 'demo-entry',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace('/src/main.tsx', '/src/demo/main.tsx') },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (mode === 'demo') {
    return {
      base: process.env.DEMO_BASE ?? '/CalFuel/',
      build: { outDir: 'dist-demo' },
      define: Object.fromEntries(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_API_URL'].map((k) => [`import.meta.env.${k}`, '""'])),
      plugins: [react(), demoEntry(), csp(cspFor().replace(/connect-src [^;]*/, "connect-src 'self'"))],
    }
  }
  return {
  plugins: [
    react(),
    csp(cspFor(env.VITE_SUPABASE_URL, env.VITE_API_URL || undefined)),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { importScripts: ['/push-sw.js'] },
      manifest: {
        name: 'CalFuel',
        short_name: 'CalFuel',
        display: 'standalone',
        background_color: '#070A12',
        theme_color: '#070A12',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
  }
})
