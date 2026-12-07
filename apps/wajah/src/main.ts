import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buatAplikasi } from './server.js';
import { Kolam } from './kolam.js';
import { BERKAS_PENGENAL, BERKAS_YUNET } from './sidik-node.js';
import { FACE_MODEL } from '@laksamana/wajah';

// Service entry: refuse to start without a signing secret, load one ORT
// session per worker, then serve POST /face/v1/sidik + GET /face/healthz.
//
// Env: HRIS_FACE_SECRET (wajib), HRIS_FACE_KID (default "utama"),
// PORT (default 8080), WAJAH_WORKER (default 2, ~350 MB RAM each),
// WAJAH_MODEL_DIR (default ../models, isi lewat scripts/unduh-model.mjs).

const MODEL_ID = FACE_MODEL;

function wajibEnv(nama: string, bawaan?: string): string {
  const v = process.env[nama];
  if (v !== undefined && v !== '') return v;
  if (bawaan !== undefined) return bawaan;
  console.error(`HRIS_FACE_SECRET belum diisi: set env ${nama} dengan secret acak 32 byte yang sama dengan API, lalu jalankan lagi.`);
  process.exit(1);
}

function modelDir(): string {
  const dariEnv = process.env.WAJAH_MODEL_DIR;
  if (dariEnv) return dariEnv;
  return resolve(dirname(fileURLToPath(import.meta.url)), '../models');
}

function revModel(dir: string): string {
  const berkas = resolve(dir, BERKAS_PENGENAL);
  if (!existsSync(berkas) || !existsSync(resolve(dir, BERKAS_YUNET))) {
    console.error(`Model wajah tidak ketemu di ${dir}: jalankan node scripts/unduh-model.mjs atau set WAJAH_MODEL_DIR.`);
    process.exit(1);
  }
  return createHash('sha256').update(readFileSync(berkas)).digest('hex').slice(0, 12);
}

const secret = wajibEnv('HRIS_FACE_SECRET');
const kid = wajibEnv('HRIS_FACE_KID', 'utama');
const port = Number(process.env.PORT ?? '8080');
const jumlah = Math.max(1, Number(process.env.WAJAH_WORKER ?? '2') || 2);
const dir = modelDir();
const rev = revModel(dir);

const kolam = await Kolam.buat(jumlah, dir);
const srv = createServer(
  buatAplikasi({
    sidik: async (jpeg) => {
      const p = kolam.ambil();
      if (!p) throw new Error('Pekerja habis.');
      try {
        return await p.kirim(jpeg.toString('base64'));
      } finally {
        kolam.lepas(p);
      }
    },
    secret,
    kid,
    modelId: MODEL_ID,
    rev,
    pekerja: jumlah,
  }),
);

const mati = () => {
  srv.close(() => {});
  void kolam.tutup().then(() => process.exit(0));
};
process.on('SIGTERM', mati);
process.on('SIGINT', mati);

srv.listen(port, '0.0.0.0', () => {
  console.log(JSON.stringify({ siap: true, port, pekerja: jumlah, model: MODEL_ID, rev }));
});
