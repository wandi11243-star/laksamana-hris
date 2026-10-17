import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { muatManifes, namaCache } from '../data';
import { decodeJpeg, resizeBilinear, toBgrNchw, toRgbNchw, type RgbImage } from './piksel';
import {
  DESCRIPTOR_DIM,
  assertDescriptor,
} from './matematika';
import {
  YUNET_INPUT,
  decodeAll,
  type YunetFace,
  type YunetOutputs,
} from './yunet';
import { SFACE_SIZE, estimateSimilarity, l2Normalize, warpCrop } from './sface';

// On-device face pipeline on the web (A2): YuNet (detection + 5 landmarks,
// MIT) + SFace int8 (opencv_zoo, Apache-2.0) on onnxruntime-web WASM.
// Model id `sface-2021dec-int8`, cosine metric. No liveness (A4).
// Single-shot per capture (memory-safe): photo -> 640px -> YuNet on
// 320x320 -> exactly one face -> align 112x112 -> SFace 128-dim, L2.

export {
  DESCRIPTOR_DIM,
  assertDescriptor,
  cosineDistance,
  euclideanDistance,
} from './matematika';
export type { RgbImage };

// Detection photo width (aspect kept). YuNet sees faces 10..300px at 320,
// so 640px keeps small faces detectable while staying memory-safe.
export const DETEKSI_LEBAR = 640;

const YUNET_URL = '/models/face_detection_yunet_2026may.onnx';
const SFACE_URL = '/models/face_recognition_sface_2021dec_int8.onnx';
const ORT_MJS_URL = '/ort/ort-wasm-simd-threaded.mjs';
const ORT_WASM_URL = '/ort/ort-wasm-simd-threaded.wasm';

// Every load failure points at the download screen (/siapkan), never at a
// blind page reload: missing bytes are fixed by downloading, not retrying.
export class GalatMuatModel extends Error {
  constructor(pesan: string) {
    super(pesan);
    this.name = 'GalatMuatModel';
  }
}

// ---------------------------------------------------------------- sessions

// onnxruntime-web loads on first use, not at import: one singleton session
// per model per page load (iPhone WASM memory is 300-500 MB; exhausting it
// reloads the tab with no error, so there is exactly one of each).
// The wasm-only build (no WebGPU, no WebGL) keeps the bundle lean.
type Ort = typeof import('onnxruntime-web/wasm');
let ort: Ort | null = null;
let yunet: InferenceSession | null = null;
let sface: InferenceSession | null = null;

function swMengendalikan(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
}

// First-visit file source (D3): the waiting service worker does not control
// the page yet, so URL loads would re-download. Read the verified bytes
// straight from the versioned cache instead. Sizes are checked; hashes were
// verified on write.
async function bacaCacheLangsung(daftar: string[]): Promise<Map<string, ArrayBuffer> | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const m = await muatManifes();
    const cache = await caches.open(namaCache(m.rev));
    const hasil = new Map<string, ArrayBuffer>();
    for (const url of daftar) {
      const res = await cache.match(url);
      if (!res) return null;
      const buf = await res.arrayBuffer();
      const baris = m.berkas.find((b) => b.url === url);
      if (!baris || buf.byteLength !== baris.ukuran) return null;
      hasil.set(url, buf);
    }
    return hasil;
  } catch {
    return null;
  }
}

async function muatOrt(): Promise<Ort> {
  if (!ort) {
    try {
      ort = await import('onnxruntime-web/wasm');
    } catch {
      throw new GalatMuatModel('Mesin pengenal wajah gagal dimuat. Buka layar Siapkan aplikasi untuk mengunduh datanya.');
    }
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = 'error';
    if (swMengendalikan()) {
      ort.env.wasm.wasmPaths = '/ort/';
    } else {
      const langsung = await bacaCacheLangsung([ORT_MJS_URL, ORT_WASM_URL]);
      const mjs = langsung?.get(ORT_MJS_URL);
      const wasm = langsung?.get(ORT_WASM_URL);
      if (mjs && wasm) {
        const mjsUrl = URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' }));
        ort.env.wasm.wasmPaths = { mjs: mjsUrl, wasm: mjsUrl };
        ort.env.wasm.wasmBinary = wasm;
      } else {
        ort.env.wasm.wasmPaths = '/ort/';
      }
    }
  }
  return ort;
}

async function sesiYunet(): Promise<InferenceSession> {
  if (!yunet) {
    const o = await muatOrt();
    try {
      if (swMengendalikan()) {
        yunet = await o.InferenceSession.create(YUNET_URL, { executionProviders: ['wasm'] });
      } else {
        const langsung = await bacaCacheLangsung([YUNET_URL]);
        const buf = langsung?.get(YUNET_URL);
        yunet = buf
          ? await o.InferenceSession.create(buf, { executionProviders: ['wasm'] })
          : await o.InferenceSession.create(YUNET_URL, { executionProviders: ['wasm'] });
      }
    } catch {
      throw new GalatMuatModel('Model deteksi wajah gagal dimuat. Buka layar Siapkan aplikasi untuk mengunduh datanya.');
    }
  }
  return yunet;
}

async function sesiSface(): Promise<InferenceSession> {
  if (!sface) {
    const o = await muatOrt();
    try {
      if (swMengendalikan()) {
        sface = await o.InferenceSession.create(SFACE_URL, { executionProviders: ['wasm'] });
      } else {
        const langsung = await bacaCacheLangsung([SFACE_URL]);
        const buf = langsung?.get(SFACE_URL);
        sface = buf
          ? await o.InferenceSession.create(buf, { executionProviders: ['wasm'] })
          : await o.InferenceSession.create(SFACE_URL, { executionProviders: ['wasm'] });
      }
    } catch {
      throw new GalatMuatModel('Model pengenal wajah gagal dimuat. Buka layar Siapkan aplikasi untuk mengunduh datanya.');
    }
  }
  return sface;
}

/** Preload both models once (call when the camera screen opens). */
export async function muatModel(): Promise<void> {
  await Promise.all([sesiYunet(), sesiSface()]);
}

// ---------------------------------------------------------------- pipeline

async function tensorNchw(data: Float32Array, n: number, c: number, h: number, w: number): Promise<Tensor> {
  const o = await muatOrt();
  return new o.Tensor('float32', data, [n, c, h, w]);
}

/** Group YuNet outputs by stride: names cls/obj/bbox/kps *_8|16|32, else positional. */
export function kelompokYunet(names: readonly string[], values: Float32Array[], _dims: number[][]): YunetOutputs {
  const strides = [8, 16, 32];
  const ambil = (prefix: string): Float32Array[] | null => {
    const rows = strides.map((s) => {
      const i = names.findIndex((n) => n.startsWith(prefix) && (n.endsWith(`_${s}`) || n.includes(`_${s}_`) || n === `${prefix}_${s}`));
      return i;
    });
    if (rows.some((i) => i < 0)) return null;
    const out: Float32Array[] = [];
    for (const i of rows) {
      const v = values[i];
      if (!v) return null;
      out.push(v);
    }
    return out;
  };
  const cls = ambil('cls');
  const obj = ambil('obj');
  const bbox = ambil('bbox');
  const kps = ambil('kps');
  if (cls && obj && bbox && kps) {
    // Grid side from the cell count (the 2026may model reports 3D
    // [1,cells,1] dims, so rows/cols come from sqrt(cells): 40/20/10).
    const sisi = (v: Float32Array): number => Math.round(Math.sqrt(v.length));
    return {
      cls,
      obj,
      bbox,
      kps,
      cols: cls.map(sisi),
      rows: cls.map(sisi),
    };
  }
  // Positional fallback: [cls8,cls16,cls32,obj8,...,bbox8,...,kps8,...].
  if (values.length < 12) throw new Error('Output YuNet tidak dikenal.');
  const at = (k: number): Float32Array[] => {
    const a = values[k];
    const b = values[k + 1];
    const c = values[k + 2];
    if (!a || !b || !c) throw new Error('Output YuNet tidak dikenal.');
    return [a, b, c];
  };
  const kelompok = at(0);
  const sisi = (v: Float32Array): number => Math.round(Math.sqrt(v.length));
  return {
    cls: at(0),
    obj: at(3),
    bbox: at(6),
    kps: at(9),
    cols: kelompok.map(sisi),
    rows: kelompok.map(sisi),
  };
}

/** Run YuNet on a 320x320 RGB image; coordinates come back in 320-space. */
export async function deteksiWajah(foto320: RgbImage): Promise<YunetFace[]> {
  const sesi = await sesiYunet();
  const inputName = sesi.inputNames[0];
  if (!inputName) throw new Error('Input YuNet tidak dikenal.');
  const feeds: Record<string, Tensor> = {
    [inputName]: await tensorNchw(toBgrNchw(foto320), 1, 3, YUNET_INPUT, YUNET_INPUT),
  };
  const hasil = await sesi.run(feeds);
  const names = sesi.outputNames;
  const values: Float32Array[] = [];
  const dims: number[][] = [];
  for (const n of names) {
    const t = hasil[n] as Tensor;
    values.push(Float32Array.from(t.data as Float32Array));
    dims.push([...(t.dims as number[])]);
  }
  return decodeAll(kelompokYunet(names, values, dims));
}

/** Align one face (320-space landmarks) from the detection photo to 112x112. */
export function selaraskan(foto: RgbImage, wajah: YunetFace): RgbImage {
  const sx = foto.width / YUNET_INPUT;
  const sy = foto.height / YUNET_INPUT;
  const l = wajah.landmarks;
  const src: [number, number][] = [
    [l[0] * sx, l[1] * sy],
    [l[2] * sx, l[3] * sy],
    [l[4] * sx, l[5] * sy],
    [l[6] * sx, l[7] * sy],
    [l[8] * sx, l[9] * sy],
  ];
  return warpCrop(foto, estimateSimilarity(src));
}

/** Run SFace on an aligned 112x112 RGB crop. */
export async function vektorSface(crop112: RgbImage): Promise<number[]> {
  const sesi = await sesiSface();
  const inputName = sesi.inputNames[0];
  const outName = sesi.outputNames[0];
  if (!inputName || !outName) throw new Error('Output SFace tidak dikenal.');
  const hasil = await sesi.run({ [inputName]: await tensorNchw(toRgbNchw(crop112), 1, 3, SFACE_SIZE, SFACE_SIZE) });
  const t = hasil[outName] as Tensor;
  return l2Normalize(Array.from(t.data as Float32Array));
}

/**
 * Full single-shot pipeline from decoded RGB pixels: downscale to 640px
 * wide, YuNet detect, exactly-one-face gate, align, SFace embed.
 */
export async function embedDariPiksel(foto: RgbImage): Promise<number[]> {
  const lebar = Math.min(DETEKSI_LEBAR, foto.width);
  const tinggi = Math.max(1, Math.round((foto.height * lebar) / foto.width));
  const kecil = resizeBilinear(foto, lebar, tinggi);
  const kecil320 = resizeBilinear(kecil, YUNET_INPUT, YUNET_INPUT);
  const wajah = await deteksiWajah(kecil320);
  if (wajah.length === 0) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  if (wajah.length > 1) throw new Error('Pastikan hanya satu wajah terlihat.');
  const top = [...wajah].sort((a, b) => b.score - a.score)[0];
  if (!top) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  // Landmarks come back in stretched 320-space; scale each axis back onto
  // the aspect-kept detection photo before aligning.
  const l = top.landmarks;
  const src: [number, number][] = [
    [(l[0] * kecil.width) / YUNET_INPUT, (l[1] * kecil.height) / YUNET_INPUT],
    [(l[2] * kecil.width) / YUNET_INPUT, (l[3] * kecil.height) / YUNET_INPUT],
    [(l[4] * kecil.width) / YUNET_INPUT, (l[5] * kecil.height) / YUNET_INPUT],
    [(l[6] * kecil.width) / YUNET_INPUT, (l[7] * kecil.height) / YUNET_INPUT],
    [(l[8] * kecil.width) / YUNET_INPUT, (l[9] * kecil.height) / YUNET_INPUT],
  ];
  const crop = warpCrop(kecil, estimateSimilarity(src));
  const descriptor = await vektorSface(crop);
  assertDescriptor(descriptor);
  if (descriptor.length !== DESCRIPTOR_DIM) {
    throw new Error(`Model mengeluarkan ${descriptor.length} dimensi, harus ${DESCRIPTOR_DIM}.`);
  }
  return descriptor;
}

/** Decode a canvas frame to RGB pixels (canvas re-encode already stripped EXIF). */
export function pikselDariKanvas(kanvas: HTMLCanvasElement): RgbImage {
  const ctx = kanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Kanvas tidak bisa dibaca di peramban ini.');
  const { width, height } = kanvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  const rgb = new Float32Array(width * height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i] ?? 0;
    rgb[j + 1] = data[i + 1] ?? 0;
    rgb[j + 2] = data[i + 2] ?? 0;
  }
  return { width, height, rgb };
}

export { decodeJpeg };
