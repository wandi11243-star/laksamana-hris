// Fetch the AuraFace v1 recognizer (Apache-2.0, ~260 MB, too big for git)
// into the model folder, verify its sha256, and copy YuNet next to it so
// one folder holds every model, plus the liveness models (in git). Usage: node scripts/unduh-model.mjs [dir]
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AKAR = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] ?? resolve(AKAR, '../models'));
const URL_MODEL =
  'https://huggingface.co/fal/AuraFace-v1/resolve/af6d057c9b0ec4071d4c49c80e3539258798b609/glintr100.onnx';
const SHA = 'a7933ea5330113b01c9b60351d8f4c33003f145d8470ac5f0e52ee2effe25c60';
const BERKAS = 'auraface_v1_glintr100.onnx';
const YUNET = 'face_detection_yunet_2026may.onnx';

function sha256(p) {
  return new Promise((ok, gagal) => {
    const h = createHash('sha256');
    createReadStream(p).on('data', (b) => h.update(b)).on('end', () => ok(h.digest('hex'))).on('error', gagal);
  });
}

mkdirSync(dir, { recursive: true });
const tujuan = resolve(dir, BERKAS);
if (!existsSync(tujuan) || (await sha256(tujuan)) !== SHA) {
  console.log(`Mengunduh ${BERKAS}…`);
  const res = await fetch(URL_MODEL);
  if (!res.ok) throw new Error(`Unduh gagal: HTTP ${res.status}`);
  const sementara = `${tujuan}.unduh`;
  await writeFile(sementara, Buffer.from(await res.arrayBuffer()));
  if ((await sha256(sementara)) !== SHA) throw new Error('sha256 model AuraFace tidak cocok.');
  renameSync(sementara, tujuan);
}
const yunetAsal = resolve(AKAR, '../../web/public/models', YUNET);
if (existsSync(yunetAsal) && resolve(dir, YUNET) !== yunetAsal) copyFileSync(yunetAsal, resolve(dir, YUNET));
// Liveness (MiniFASNet, Apache-2.0): small, committed, verified here.
const LIVENESS = {
  'minifasnet_v2_2.7_80x80.onnx': '8ef3cfe615722a5428a7216547e412a90d9958d47556801dc0e97b065ab22131',
  'minifasnet_v1se_4.0_80x80.onnx': '92052af8fc3587f272c78e1d3918344cfb919634ccb4118b1218f8f1a896ca5b',
};
for (const [nama, sha] of Object.entries(LIVENESS)) {
  const asal = resolve(AKAR, '../model-liveness', nama);
  if ((await sha256(asal)) !== sha) throw new Error(`sha256 ${nama} tidak cocok.`);
  copyFileSync(asal, resolve(dir, nama));
}
console.log(`Model siap di ${dir}`);
