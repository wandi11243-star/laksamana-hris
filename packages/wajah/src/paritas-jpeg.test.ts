// @vitest-environment node
// Parity gate for the server-side move (A3, prompt section 5): enrolled
// descriptors were computed on-device from canvas pixels, while the VPS
// computes from the uploaded JPEG q0.7 bytes. The move is safe only if
// that encode round-trip barely moves the vector (max <= 0.05, far below
// the 0.637 match threshold) and no match verdict changes.
//
// Fixtures (committed, free licenses, never employee photos): same three
// as model.test.ts (obama-a/b public domain, merkel-b CC BY-SA 3.0 de).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import { decode, encode } from 'jpeg-js';
import { describe, expect, it } from 'vitest';
import { cosineDistance } from './matematika.js';
import { resizeBilinear, toBgrNchw, toRgbNchw, type RgbImage } from './piksel.js';
import { YUNET_INPUT, decodeAll } from './yunet.js';
import { SFACE_SIZE, estimateSimilarity, l2Normalize, warpCrop } from './sface.js';
import { DETEKSI_LEBAR, kelompokYunet } from './pipeline.js';

const MODEL = resolve(dirname(fileURLToPath(import.meta.url)), '../../../apps/web/public/models');
const FIKS = resolve(dirname(fileURLToPath(import.meta.url)), './__fixtures__');
const AMBANG = 0.637;
const FOTO_LEBAR = 720;

let yunet: InferenceSession | null = null;
let sface: InferenceSession | null = null;

async function sesi(): Promise<void> {
  yunet ??= await InferenceSession.create(resolve(MODEL, 'face_detection_yunet_2026may.onnx'));
  sface ??= await InferenceSession.create(resolve(MODEL, 'face_recognition_sface_2021dec_int8.onnx'));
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

// What the HP uploads (Kamera.tsx: JPEG 720px q0.7), decoded the way the
// VPS will decode it with jpeg-js.
function lewatJpeg(foto: RgbImage): RgbImage {
  const lebar = Math.min(FOTO_LEBAR, foto.width);
  const kecil = resizeBilinear(foto, lebar, Math.max(1, Math.round((foto.height * lebar) / foto.width)));
  const rgba = Buffer.alloc(kecil.width * kecil.height * 4);
  for (let i = 0, j = 0; i < kecil.rgb.length; i += 3, j += 4) {
    rgba[j] = Math.max(0, Math.min(255, Math.round(kecil.rgb[i] ?? 0)));
    rgba[j + 1] = Math.max(0, Math.min(255, Math.round(kecil.rgb[i + 1] ?? 0)));
    rgba[j + 2] = Math.max(0, Math.min(255, Math.round(kecil.rgb[i + 2] ?? 0)));
    rgba[j + 3] = 255;
  }
  const jpeg = encode({ data: rgba, width: kecil.width, height: kecil.height }, 70);
  const raw = decode(jpeg.data, { maxMemoryUsageInMB: 96 });
  const rgb = new Float32Array(raw.width * raw.height * 3);
  for (let i = 0, j = 0; i < raw.data.length; i += 4, j += 3) {
    rgb[j] = raw.data[i] ?? 0;
    rgb[j + 1] = raw.data[i + 1] ?? 0;
    rgb[j + 2] = raw.data[i + 2] ?? 0;
  }
  return { width: raw.width, height: raw.height, rgb };
}

async function embedDariPikselNode(foto: RgbImage): Promise<number[]> {
  await sesi();
  const lebar = Math.min(DETEKSI_LEBAR, foto.width);
  const kecil = resizeBilinear(foto, lebar, Math.max(1, Math.round((foto.height * lebar) / foto.width)));
  const kecil320 = resizeBilinear(kecil, YUNET_INPUT, YUNET_INPUT);
  const ys = yunet!;
  const inY = ys.inputNames[0];
  if (!inY) throw new Error('Input YuNet tidak dikenal.');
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
  if (wajah.length !== 1) throw new Error(`${wajah.length} wajah, harus tepat satu.`);
  const top = wajah[0];
  if (!top) throw new Error('Wajah hilang.');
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
  const inS = ss.inputNames[0];
  const outS = ss.outputNames[0];
  if (!inS || !outS) throw new Error('Input/output SFace tidak dikenal.');
  const sOut = await ss.run({
    [inS]: new Tensor('float32', toRgbNchw(crop), [1, 3, SFACE_SIZE, SFACE_SIZE]),
  });
  const t = sOut[outS];
  if (!t) throw new Error('Output SFace hilang.');
  return l2Normalize(Array.from(t.data as Float32Array));
}

describe('paritas piksel vs JPEG q0.7', () => {
  it('selisih <= 0,05 dan semua vonis sama', { timeout: 300000 }, async () => {
    const nama = ['obama-a.jpg', 'obama-b.jpg', 'merkel-b.jpg'];
    const piksel: Record<string, number[]> = {};
    const jpeg: Record<string, number[]> = {};
    for (const n of nama) {
      const asli = baca(n);
      piksel[n] = await embedDariPikselNode(asli);
      jpeg[n] = await embedDariPikselNode(lewatJpeg(asli));
      const d = cosineDistance(piksel[n]!, jpeg[n]!);
      console.log(`${n}: jarak piksel-vs-jpeg = ${d.toFixed(4)}`);
      expect(d).toBeLessThanOrEqual(0.05);
    }
    // Verdicts must not change: every same-person pair matches, every
    // different-person pair does not, in both worlds and across them.
    const sama = ['obama-a.jpg', 'obama-b.jpg'];
    for (const a of sama) {
      for (const b of sama) {
        for (const [da, db] of [
          [piksel[a]!, piksel[b]!],
          [jpeg[a]!, jpeg[b]!],
          [piksel[a]!, jpeg[b]!],
        ] as const) {
          expect(cosineDistance(da, db)).toBeLessThan(AMBANG);
        }
      }
    }
    for (const a of sama) {
      for (const [da, db] of [
        [piksel[a]!, piksel['merkel-b.jpg']!],
        [jpeg[a]!, jpeg['merkel-b.jpg']!],
        [piksel[a]!, jpeg['merkel-b.jpg']!],
      ] as const) {
        expect(cosineDistance(da, db)).toBeGreaterThan(AMBANG);
      }
    }
  });
});
