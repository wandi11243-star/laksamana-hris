// Copies onnxruntime-web wasm glue from node_modules to public/ort so the
// files are self-hosted (never CDN) and precached by the service worker.
// Idempotent: skips files that are already up to date.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '../');
const tujuan = resolve(web, 'public/ort');
const require = createRequire(resolve(web, 'package.json'));
const dist = dirname(require.resolve('onnxruntime-web'));

const BERKAS = ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs'];

mkdirSync(tujuan, { recursive: true });
for (const nama of BERKAS) {
  const dari = resolve(dist, nama);
  const ke = resolve(tujuan, nama);
  if (existsSync(ke) && statSync(ke).mtimeMs >= statSync(dari).mtimeMs) continue;
  copyFileSync(dari, ke);
  console.log(`[salin-ort] ${nama}`);
}
