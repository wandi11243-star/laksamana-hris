import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { muatManifes, namaCache } from '../data';
import {
  deteksiWajah as deteksiBersama,
  selaraskan as selaraskanBersama,
  type PelariSesi,
  type RgbImage,
  type YunetFace,
} from '@laksamana/wajah';

export {
  DESCRIPTOR_DIM,
  DETEKSI_LEBAR,
  assertDescriptor,
  cosineDistance,
  decodeJpeg,
  euclideanDistance,
  type RgbImage,
} from '@laksamana/wajah';

// On-device YuNet detection on the web (kept for /dev/kalibrasi's
// detection probe). Recognition runs only on the face service (AuraFace),
// so the phone never loads a recognizer. The math lives in
// `@laksamana/wajah`; this file only adapts the web ORT session.

const YUNET_URL = '/models/face_detection_yunet_2026may.onnx';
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
      throw new GalatMuatModel('Mesin pengenal wajah gagal dimuat. Buka layar Unduh data untuk mengunduh datanya.');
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
      throw new GalatMuatModel('Model deteksi wajah gagal dimuat. Buka layar Unduh data untuk mengunduh datanya.');
    }
  }
  return yunet;
}

/** Preload the detector once (call when the camera screen opens). */
export async function muatModel(): Promise<void> {
  await sesiYunet();
}

// ---------------------------------------------------------------- adaptor

async function tensorNchw(data: Float32Array, n: number, c: number, h: number, w: number): Promise<Tensor> {
  const o = await muatOrt();
  return new o.Tensor('float32', data, [n, c, h, w]);
}

/** onnxruntime-web adaptor for the shared pipeline. */
async function pelariWeb(): Promise<PelariSesi> {
  const yunetSesi = await sesiYunet();
  return {
    yunet: async (bgrNchw) => {
      const inputName = yunetSesi.inputNames[0];
      if (!inputName) throw new Error('Input YuNet tidak dikenal.');
      const hasil = await yunetSesi.run({ [inputName]: await tensorNchw(bgrNchw, 1, 3, 320, 320) });
      const nama = [...yunetSesi.outputNames];
      const nilai: Float32Array[] = [];
      const dims: number[][] = [];
      for (const n of nama) {
        const t = hasil[n] as Tensor;
        nilai.push(Float32Array.from(t.data as Float32Array));
        dims.push([...(t.dims as number[])]);
      }
      return { nama, nilai, dims };
    },
    kenali: () => Promise.reject(new Error('Pengenal wajah hanya jalan di layanan wajah.')),
  };
}

// ---------------------------------------------------------------- pipeline

/** Run YuNet on a 320x320 RGB image; coordinates come back in 320-space. */
export async function deteksiWajah(foto320: RgbImage): Promise<YunetFace[]> {
  return deteksiBersama(foto320, await pelariWeb());
}

/** Align one face (320-space landmarks) from the detection photo to 112x112. */
export function selaraskan(foto: RgbImage, wajah: YunetFace): RgbImage {
  return selaraskanBersama(foto, wajah);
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
