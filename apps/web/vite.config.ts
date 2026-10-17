import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// API origin is baked at build time (hosting decision, ADR-0010).
const apiBase = process.env.VITE_API_BASE_URL ?? 'https://dev-api.laksamanamuda.id/api/v1';

// The app shell below never contains /ort/* or /models/*: those files are
// downloaded by the app itself into versioned hris-data-r* caches
// (lib/data, D3) and served by public/sw-data.js. data-manifest.json is
// network-only (same file). No revision override is needed: the manifest
// rev changes exactly when the bytes change.
export default defineConfig({
  resolve: {
    // Use the non-bundled ORT build: its wasm stays external and loads
    // from self-hosted /ort/ (never CDN), never duplicated into assets/.
    conditions: ['onnxruntime-web-use-extern-wasm'],
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'HRIS Laksamana Muda',
        short_name: 'HRIS',
        description: 'Absen, pengajuan, dan skor kru Laksamana Muda.',
        lang: 'id',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#8B6914',
        icons: [
          { src: 'ikon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'ikon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell only. Punching works online only: never queue requests.
        // Models + wasm are NOT precached: the app downloads them with
        // progress into hris-data-r* (see the comment above).
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        globIgnores: ['ort/**', 'models/**'],
        // Shell bundles stay small without the ~24 MB of models + wasm.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Data routes for /ort/*, /models/*, /data-manifest.json.
        importScripts: ['sw-data.js'],
      },
    }),
  ],
  define: {
    __API_BASE_URL__: JSON.stringify(apiBase),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/uji-setup.ts'],
  },
});
