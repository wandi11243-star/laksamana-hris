// On-device face embedding (decision A2): front camera frame -> crop+align
// -> MobileFaceNet TFLite -> float descriptor. No liveness (decision A4).
export const FACE_MODEL = 'mobilefacenet-v1';
export const FACE_MODEL_ASSET = 'mobilefacenet-v1.tflite';
export const DESCRIPTOR_DIM = 192;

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

// Runs the TFLite model. Requires `react-native-fast-tflite` + the model
// asset bundled under assets/models/. Throws a clear error in Expo Go
// (custom native code needs a development build).
export async function embedFace(_croppedJpegBase64: string): Promise<number[]> {
  throw new Error(
    'Model wajah belum di-bundle. Taruh mobilefacenet-v1.tflite di assets/models, ' +
      'lalu implementasikan pemanggilan react-native-fast-tflite di sini.',
  );
}

export function assertDescriptor(d: number[]): void {
  if (!Array.isArray(d) || d.length !== DESCRIPTOR_DIM) {
    throw new Error(`Descriptor harus float[${DESCRIPTOR_DIM}]`);
  }
}
