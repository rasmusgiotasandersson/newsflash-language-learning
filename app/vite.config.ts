import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { claudeCode } from './claude-code.ts'
import { benchServer } from './bench-server.ts'

// Relative base, so the same build works at any path (such as a GitHub Pages project page).
export default defineConfig(({ command }) => ({
  base: './',
  // True only under the dev server, which is where the Claude Code endpoint exists.
  define: { __CLAUDE_CODE__: JSON.stringify(command === 'serve') },
  plugins: [
    react(),
    claudeCode(),
    benchServer(),
    VitePWA({
      registerType: 'autoUpdate',
      // The guide is a page of its own, not a route of the app.
      workbox: { navigateFallbackDenylist: [/guide\.html$/] },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Newsflash Language Learning',
        short_name: 'Newsflash',
        description: 'Learn a language by reading the news in it, side by side with a translation.',
        theme_color: '#EFEDE6',
        background_color: '#EFEDE6',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}))
