// Builds public/data-manifest.json (and dist/ when present) listing the
// on-device files the app downloads itself: ORT wasm runtime + face models.
// Runs after salin-ort.mjs in dev (before vite) and after `vite build`
// (from dist, so hashes always match the shipped bytes).
// rev is the first 12 hex chars of SHA-256 over the joined file hashes.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '../');

const BERKAS = [
  { url: '/ort/ort-wasm-simd-threaded.mjs', rel: 'ort/ort-wasm-simd-threaded.mjs', label: 'Mesin pengenal' },
  { url: '/ort/ort-wasm-simd-threaded.wasm', rel: 'ort/ort-wasm-simd-threaded.wasm', label: 'Mesin pengenal' },
  { url: '/models/face_detection_yunet_2026may.onnx', rel: 'models/face_detection_yunet_2026may.onnx', label: 'Model deteksi wajah' },
  { url: '/models/face_recognition_sface_2021dec_int8.onnx', rel: 'models/face_recognition_sface_2021dec_int8.onnx', label: 'Model pengenal wajah' },
];

const shaFile = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

// dist wins when it already holds the shipped files (post-build); public
// otherwise (dev, pre-build).
const sumber = BERKAS.every((b) => existsSync(resolve(web, 'dist', b.rel))) ? 'dist' : 'public';

const berkas = BERKAS.map((b) => {
  const path = resolve(web, sumber, b.rel);
  if (!existsSync(path)) {
    console.error(`[manifes-data] hilang: ${path}`);
    process.exit(1);
  }
  return { url: b.url, ukuran: statSync(path).size, sha256: shaFile(path), label: b.label };
});

const rev = createHash('sha256')
  .update(berkas.map((b) => b.sha256).join(''))
  .digest('hex')
  .slice(0, 12);

const manifes = JSON.stringify({ rev, berkas }, null, 2) + '\n';
for (const dir of ['public', 'dist']) {
  const tujuan = resolve(web, dir);
  if (!existsSync(tujuan)) continue;
  mkdirSync(tujuan, { recursive: true });
  writeFileSync(resolve(tujuan, 'data-manifest.json'), manifes);
  console.log(`[manifes-data] ${dir}/data-manifest.json rev=${rev}`);
}
const total = berkas.reduce((a, b) => a + b.ukuran, 0);
console.log(`[manifes-data] ${berkas.length} berkas, ${(total / 1_000_000).toFixed(1)} MB dari ${sumber}/`);
