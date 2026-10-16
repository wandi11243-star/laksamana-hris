import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// API origin is baked at build time (hosting decision, ADR-0010).
const apiBase = process.env.VITE_API_BASE_URL ?? 'https://dev-api.laksamanamuda.id/api/v1';

// Bump RUNTIME_CACHE_REV when /ort/* or /models/* bytes OR their serving
// headers change. Workbox revisions are content-based, so a headers-only fix
// (e.g. the .mjs MIME fix) would otherwise leave stale Responses carrying the
// old Content-Type in existing clients' precache forever: same bytes, same
// revision, service worker never updates.
const RUNTIME_CACHE_REV = '2';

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
        // Models + wasm are immutable and precached with the shell.
        globPatterns: ['**/*.{js,css,html,png,svg,wasm,onnx,mjs}'],
        // YuNet + SFace + ORT wasm total ~25 MB: above the 2 MB default.
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Force a fresh download of the wasm runtime + models when their
        // bytes or serving headers change (see RUNTIME_CACHE_REV above).
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.map((e) =>
              // Workbox manifest URLs are relative (no leading slash).
              /^(ort|models)\//.test(e.url) ? { ...e, revision: `${e.revision}-r${RUNTIME_CACHE_REV}` } : e,
            ),
          }),
        ],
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
