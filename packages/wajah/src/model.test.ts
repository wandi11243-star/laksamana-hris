// @vitest-environment node
// End-to-end proof on real models: YuNet detects exactly one face per
// fixture, AuraFace emits a normalized 512-vector, the same person matches
// closer than two different people.
//
// Fixtures (committed, free licenses, never employee photos):
// - obama-a.jpg: White House official portrait, public domain.
// - obama-b.jpg: crop of the 2011 family portrait (Pete Souza, public
//   domain), same person, different capture.
// - merkel-b.jpg: Armin Linnartz, CC BY-SA 3.0 de ("Angela Merkel, Juli
//   2010", Wikimedia Commons).
// - palsu-minivision-f2.jpg: spoof sample of minivision-ai/
//   Silent-Face-Anti-Spoofing (Apache-2.0), images/sample/image_F2.jpg.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { decode } from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import { cosineDistance } from './matematika.js';
import { resizeBilinear, toArcfaceNchw, toBgrNchw, type RgbImage } from './piksel.js';
import { YUNET_INPUT, decodeAll } from './yunet.js';
import { SFACE_SIZE, estimateSimilarity, l2Normalize, warpCrop } from './sface.js';
import { DETEKSI_LEBAR, kelompokYunet } from './pipeline.js';

const MODEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../../apps/wajah/models');
const FIKS = resolve(dirname(fileURLToPath(import.meta.url)), './__fixtures__');

let yunet: InferenceSession | null = null;
let sface: InferenceSession | null = null;

async function sesi(): Promise<void> {
  yunet ??= await InferenceSession.create(resolve(MODEL, 'face_detection_yunet_2026may.onnx'));
  sface ??= await InferenceSession.create(resolve(MODEL, 'auraface_v1_glintr100.onnx'));
}

function namaMasukan(sesi: InferenceSession): string {
  const n = sesi.inputNames[0];
  if (!n) throw new Error('Input model tidak dikenal.');
  return n;
}

function namaKeluaran(sesi: InferenceSession): string {
  const n = sesi.outputNames[0];
  if (!n) throw new Error('Output model tidak dikenal.');
  return n;
}

function baca(nama: string): RgbImage {
  const raw = decode(readFileSync(resolve(FIKS, nama)), { maxMemoryUsageInMB: 96 });
  const rgb = new Float32Array(raw.width * raw.height * 3);
  for (let i = 0, j = 0; i < raw.data.length; i += 4, j += 3) {
    rgb[j] = raw.data[i] ?? 0;
    rgb[j + 1] = raw.data[i + 1] ?? 0;
    rgb[j + 2] = raw.data[i + 2] ?? 0;
  }
  return { width: raw.width, height: raw.height, rgb };
}

async function embed(nama: string): Promise<{ v: number[]; wajah: number }> {
  await sesi();
  const foto = baca(nama);
  const lebar = Math.min(DETEKSI_LEBAR, foto.width);
  const kecil = resizeBilinear(foto, lebar, Math.max(1, Math.round((foto.height * lebar) / foto.width)));
  const kecil320 = resizeBilinear(kecil, YUNET_INPUT, YUNET_INPUT);

  const ys = yunet!;
  const inY = namaMasukan(ys);
  const yOut = await ys.run({
    [inY]: new Tensor('float32', toBgrNchw(kecil320), [1, 3, YUNET_INPUT, YUNET_INPUT]),
  });
  const names = ys.outputNames;
  const values = names.map((n) => {
    const t = yOut[n];
    if (!t) throw new Error(`Output ${n} hilang.`);
    return Float32Array.from(t.data as Float32Array);
  });
  const dims = names.map((n) => {
    const t = yOut[n];
    if (!t) throw new Error(`Output ${n} hilang.`);
    return [...(t.dims as number[])];
  });
  const wajah = decodeAll(kelompokYunet(names, values, dims));
  if (wajah.length !== 1) throw new Error(`${nama}: ${wajah.length} wajah, harus tepat satu.`);
  const top = wajah[0];
  if (!top) throw new Error(`${nama}: wajah hilang.`);
  const l = top.landmarks;
  const src: [number, number][] = [
    [(l[0] * kecil.width) / YUNET_INPUT, (l[1] * kecil.height) / YUNET_INPUT],
    [(l[2] * kecil.width) / YUNET_INPUT, (l[3] * kecil.height) / YUNET_INPUT],
    [(l[4] * kecil.width) / YUNET_INPUT, (l[5] * kecil.height) / YUNET_INPUT],
    [(l[6] * kecil.width) / YUNET_INPUT, (l[7] * kecil.height) / YUNET_INPUT],
    [(l[8] * kecil.width) / YUNET_INPUT, (l[9] * kecil.height) / YUNET_INPUT],
  ];
  const crop = warpCrop(kecil, estimateSimilarity(src));

  const ss = sface!;
  const inS = namaMasukan(ss);
  const outS = namaKeluaran(ss);
  const sOut = await ss.run({
    [inS]: new Tensor('float32', toArcfaceNchw(crop), [1, 3, SFACE_SIZE, SFACE_SIZE]),
  });
  const t = sOut[outS];
  if (!t) throw new Error('Output SFace hilang.');
  const v = l2Normalize(Array.from(t.data as Float32Array));
  return { v, wajah: wajah.length };
}

describe('model wajah', () => {
  it('satu orang sama dekat, dua orang beda jauh', { timeout: 120000 }, async () => {
    const a = await embed('obama-a.jpg');
    const a2 = await embed('obama-b.jpg');
    const b = await embed('merkel-b.jpg');

    for (const e of [a, a2, b]) {
      expect(e.v).toHaveLength(512);
      expect(Math.hypot(...e.v)).toBeCloseTo(1, 3);
    }
    const intra = cosineDistance(a.v, a2.v);
    const inter = cosineDistance(a.v, b.v);
    console.log(`intra=${intra.toFixed(4)} inter=${inter.toFixed(4)}`);
    expect(intra).toBeLessThan(0.4);
    expect(inter).toBeGreaterThan(0.5);
    expect(intra).toBeLessThan(inter);
  });
});

describe('liveness', () => {
  it('foto asli lolos, contoh palsu ditolak', { timeout: 120000 }, async () => {
    const { muatSesi } = await import('../../../apps/wajah/src/sidik-node.js');
    const { sidikDariPiksel } = await import('./pipeline.js');
    const sesi = await muatSesi(MODEL);
    const asli = await sidikDariPiksel(baca('obama-a.jpg'), sesi.pelari);
    const palsu = await sidikDariPiksel(baca('palsu-minivision-f2.jpg'), sesi.pelari);
    expect(asli.asli).toBeGreaterThan(0.9);
    expect(palsu.asli).toBeLessThan(0.2);
  });
});
