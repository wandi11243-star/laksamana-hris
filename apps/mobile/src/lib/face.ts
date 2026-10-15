// On-device face embedding (decision A2): front camera frame -> detect+crop+align
// -> TFLite embedding -> float descriptor. No liveness (decision A4).
//
// MODEL GATE (human decision required, see apps/mobile/README.md "Model wajah"):
// no .tflite is bundled because no community MobileFaceNet weight has a clear
// commercial license (InsightFace pretrained weights are non-commercial
// research only). embedFace() throws until the owner picks a licensed model,
// drops the file under assets/models/, and records source+license+SHA256.
import { decode } from 'jpeg-js';
import type { TfliteModel } from 'react-native-fast-tflite';

export const FACE_MODEL = 'mobilefacenet-v1';
export const FACE_MODEL_ASSET = 'mobilefacenet-v1.tflite';
export const DESCRIPTOR_DIM = 192;

// Server contract (docs/api/hris.md): descriptor length must be 32..1024.
export const DESCRIPTOR_MIN = 32;
export const DESCRIPTOR_MAX = 1024;

export interface FaceCapture {
  descriptor: number[];
  model: string;
  photoBase64: string;
}

// Cosine distance; server compares with the same metric + per-model threshold.
export function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 1;
  return 1 - dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// Euclidean distance; the server supports both metrics per model
// (`wajahAmbang.<model>.metric`). Calibration measures both.
export function euclideanDistance(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

// Bounding box of one detected face in source-image pixels, as returned by
// the on-device detector (VisionCamera face-detector plugin). Used to crop
// the aligned face before embedding.
export interface FaceBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Runs the TFLite model. Requires `react-native-fast-tflite` + the model
// asset bundled under assets/models/. Throws a clear error in Expo Go
// (custom native code needs a development build).
//
// MODEL GATE: the licensed .tflite file is NOT bundled yet (see README
// "Model wajah" — no community MobileFaceNet weight is cleared for
// commercial use). When the owner picks a model:
//   1. put the file at assets/models/<model>.tflite,
//   2. record source URL + license + SHA256 in apps/mobile/README.md,
//   3. load it with loadTensorflowModel(require(...)) and pass it to
//      runEmbedding() below.
export async function embedFace(_croppedJpegBase64: string): Promise<number[]> {
  throw new Error(
    'Model wajah berlisensi belum dipilih pemilik. ' +
      'Lihat apps/mobile/README.md bagian "Model wajah".',
  );
}

export function assertDescriptor(d: number[]): void {
  if (!Array.isArray(d) || d.length < DESCRIPTOR_MIN || d.length > DESCRIPTOR_MAX) {
    throw new Error(`Descriptor harus float[${DESCRIPTOR_MIN}..${DESCRIPTOR_MAX}]`);
  }
  if (!d.every((v) => Number.isFinite(v))) {
    throw new Error('Descriptor mengandung nilai tak hingga.');
  }
}

// Tensor I/O for react-native-fast-tflite v3 (ready for the licensed model).
// The embedding crop is a 112x112 JPEG (see photo.ts cropWajah); it is
// decoded with pure-JS jpeg-js, normalized, and fed to model.runSync().
export const MODEL_INPUT = 112;
export const MODEL_CHANNELS = 3;

/** Decode a 112x112 JPEG (base64) to a normalized float tensor (HWC, RGB interleaved). */
export function cropKeTensor(croppedJpegBase64: string): Float32Array {
  const bytes = Uint8Array.from(atob(croppedJpegBase64), (c) => c.charCodeAt(0));
  const img = decode(bytes, { maxMemoryUsageInMB: 64 });
  if (img.width !== MODEL_INPUT || img.height !== MODEL_INPUT) {
    throw new Error(`Crop wajah harus ${MODEL_INPUT}x${MODEL_INPUT}.`);
  }
  const out = new Float32Array(MODEL_INPUT * MODEL_INPUT * MODEL_CHANNELS);
  const px = img.data;
  for (let i = 0; i < MODEL_INPUT * MODEL_INPUT; i++) {
    // ArcFace/MobileFaceNet standard: (x - 127.5) / 128. The final values
    // must follow the chosen model's card (README "Model wajah").
    out[i * 3] = (px[i * 4] - 127.5) / 128;
    out[i * 3 + 1] = (px[i * 4 + 1] - 127.5) / 128;
    out[i * 3 + 2] = (px[i * 4 + 2] - 127.5) / 128;
  }
  return out;
}

/** Run one embedding. Input/output buffers follow the model's card. */
export function runEmbedding(model: TfliteModel, input: Float32Array): number[] {
  const view = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  const copy = new ArrayBuffer(view.byteLength);
  new Uint8Array(copy).set(view);
  const [out] = model.runSync([copy]);
  const descriptor = Array.from(new Float32Array(out));
  assertDescriptor(descriptor);
  return descriptor;
}
