import { Asset } from 'expo-asset';
import type { InferenceSession, Tensor } from 'onnxruntime-react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decodeJpeg, resizeBilinear, toBgrNchw, toRgbNchw, type RgbImage } from './pixels';
import {
  DESCRIPTOR_DIM,
  assertDescriptor,
} from './face-math';
import {
  YUNET_INPUT,
  decodeAll,
  type YunetFace,
  type YunetOutputs,
} from './yunet';
import { SFACE_SIZE, estimateSimilarity, l2Normalize, warpCrop } from './sface';

// On-device face pipeline (hris.md A2): YuNet (detection + 5 landmarks,
// MIT) + SFace int8 (opencv_zoo, Apache-2.0) on ONNX Runtime.
// Model id `sface-2021dec-int8`, cosine metric. No liveness (A4).
// Single-shot per capture (memory-safe): takePhoto -> 640px JPEG ->
// YuNet on 320x320 -> top face -> align 112x112 -> SFace 128-dim.

// Re-exported so screens keep one import; the math itself is native-free.
export {
  DESCRIPTOR_DIM,
  DESCRIPTOR_MAX,
  DESCRIPTOR_MIN,
  FACE_MODEL,
  assertDescriptor,
  cosineDistance,
  euclideanDistance,
} from './face-math';

// Detection photo width (aspect kept). YuNet sees faces 10..300px at 320,
// so 640px keeps small faces detectable while staying memory-safe.
export const DETEKSI_LEBAR = 640;

const YUNET_FILE = 'face_detection_yunet_2026may.onnx';
const SFACE_FILE = 'face_recognition_sface_2021dec_int8bq.onnx';

export interface FaceCapture {
  descriptor: number[];
  model: string;
  photoBase64: string;
}

// ---------------------------------------------------------------- sessions

// ONNX Runtime is loaded on first use, not at import: its binding calls the
// native module while the file is evaluated, so a build without the module
// used to take every screen importing this file down with it.
type Ort = typeof import('onnxruntime-react-native');
let ort: Ort | null = null;

function muatOrt(): Ort {
  if (!ort) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- deferred native load
      ort = require('onnxruntime-react-native') as Ort;
    } catch {
      throw new Error('Modul pengenal wajah tidak tersedia di aplikasi ini. Pasang versi aplikasi terbaru.');
    }
  }
  return ort;
}

let yunet: InferenceSession | null = null;
let sface: InferenceSession | null = null;

async function modelPath(nama: string): Promise<string> {
  // Bundle asset -> on-device file; ONNX Runtime opens the plain path.
  const [{ localUri }] = await Asset.loadAsync([
    nama === YUNET_FILE
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles .onnx via require
      ? require('../../assets/models/face_detection_yunet_2026may.onnx')
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles .onnx via require
      : require('../../assets/models/face_recognition_sface_2021dec_int8bq.onnx'),
  ]);
  if (!localUri) throw new Error('Aset model tidak terbaca.');
  return localUri.replace(/^file:\/\//, '');
}

async function sesiYunet(): Promise<InferenceSession> {
  if (!yunet) yunet = await muatOrt().InferenceSession.create(await modelPath(YUNET_FILE));
  return yunet;
}

async function sesiSface(): Promise<InferenceSession> {
  if (!sface) sface = await muatOrt().InferenceSession.create(await modelPath(SFACE_FILE));
  return sface;
}

// ---------------------------------------------------------------- pipeline

function tensorNchw(data: Float32Array, n: number, c: number, h: number, w: number): Tensor {
  const { Tensor: OrtTensor } = muatOrt();
  return new OrtTensor('float32', data, [n, c, h, w]);
}

/** Group YuNet outputs by stride: names cls/obj/bbox/kps *_8|16|32, else positional. */
function kelompokYunet(names: readonly string[], values: Float32Array[], dims: number[][]): YunetOutputs {
  const strides = [8, 16, 32];
  const ambil = (prefix: string): Float32Array[] | null => {
    const rows = strides.map((s) => {
      const i = names.findIndex((n) => n.startsWith(prefix) && (n.endsWith(`_${s}`) || n.includes(`_${s}_`) || n === `${prefix}_${s}`));
      return i;
    });
    if (rows.some((i) => i < 0)) return null;
    return rows.map((i) => values[i]);
  };
  const dimsAmbil = (prefix: string): number[][] | null => {
    const rows = strides.map((s) => {
      const i = names.findIndex((n) => n.startsWith(prefix) && (n.endsWith(`_${s}`) || n.includes(`_${s}_`) || n === `${prefix}_${s}`));
      return i;
    });
    if (rows.some((i) => i < 0)) return null;
    return rows.map((i) => dims[i]);
  };
  const cls = ambil('cls');
  const obj = ambil('obj');
  const bbox = ambil('bbox');
  const kps = ambil('kps');
  const dd = dimsAmbil('cls');
  if (cls && obj && bbox && kps && dd) {
    return {
      cls,
      obj,
      bbox,
      kps,
      cols: dd.map((d) => d[3]),
      rows: dd.map((d) => d[2]),
    };
  }
  // Positional fallback: [cls8,cls16,cls32,obj8,...,bbox8,...,kps8,...].
  if (values.length < 12) throw new Error('Output YuNet tidak dikenal.');
  const at = (k: number): Float32Array[] => [values[k], values[k + 1], values[k + 2]];
  const dt = (k: number): number[][] => [dims[k], dims[k + 1], dims[k + 2]];
  return {
    cls: at(0),
    obj: at(3),
    bbox: at(6),
    kps: at(9),
    cols: dt(0).map((d) => d[3]),
    rows: dt(0).map((d) => d[2]),
  };
}

/** Run YuNet on a 320x320 RGB image; coordinates come back in 320-space. */
export async function deteksiWajah(foto320: RgbImage): Promise<YunetFace[]> {
  const sesi = await sesiYunet();
  const inputName = sesi.inputNames[0];
  const feeds: Record<string, Tensor> = {
    [inputName]: tensorNchw(toBgrNchw(foto320), 1, 3, YUNET_INPUT, YUNET_INPUT),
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
  const hasil = await sesi.run({ [inputName]: tensorNchw(toRgbNchw(crop112), 1, 3, SFACE_SIZE, SFACE_SIZE) });
  const t = hasil[sesi.outputNames[0]] as Tensor;
  return l2Normalize(Array.from(t.data as Float32Array));
}

/**
 * Full single-shot pipeline from a camera photo URI: downscale to 640px,
 * YuNet detect, exactly-one-face gate, align, SFace embed.
 */
export async function embedFace(photoUri: string): Promise<number[]> {
  const out = await manipulateAsync(photoUri, [{ resize: { width: DETEKSI_LEBAR } }], {
    compress: 0.85,
    format: SaveFormat.JPEG,
    base64: true,
  });
  if (!out.base64) throw new Error('Gagal membaca foto.');
  const foto = decodeJpeg(out.base64);
  const kecil320 = resizeBilinear(foto, YUNET_INPUT, YUNET_INPUT);
  const wajah = await deteksiWajah(kecil320);
  if (wajah.length === 0) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  if (wajah.length > 1) throw new Error('Pastikan hanya satu wajah terlihat.');
  const top = [...wajah].sort((a, b) => b.score - a.score)[0];
  const crop = selaraskan(foto, top);
  const descriptor = await vektorSface(crop);
  assertDescriptor(descriptor);
  if (descriptor.length !== DESCRIPTOR_DIM) {
    throw new Error(`Model mengeluarkan ${descriptor.length} dimensi, harus ${DESCRIPTOR_DIM}.`);
  }
  return descriptor;
}
