// Pure face math (no native imports): distances, descriptor guard, model id.
// Safe to import in jest. Session/pipeline code lives in face.ts/yunet.ts/sface.ts.

// AuraFace v1 (ResNet100 ArcFace, Apache-2.0), run only on the face service.
export const FACE_MODEL = 'auraface-v1';
export const DESCRIPTOR_DIM = 512;

// Server contract (docs/api/hris.md): descriptor length must be 32..1024.
export const DESCRIPTOR_MIN = 32;
export const DESCRIPTOR_MAX = 1024;

// Cosine distance; the server compares with the same metric + per-model threshold.
export function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 1;
  return 1 - dot / (Math.sqrt(na) * Math.sqrt(nb));
}

// Euclidean distance; the server supports both metrics per model
// (`wajahAmbang.<model>.metric`). Calibration measures both.
export function euclideanDistance(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    s += d * d;
  }
  return Math.sqrt(s);
}

export function assertDescriptor(d: number[]): void {
  if (!Array.isArray(d) || d.length < DESCRIPTOR_MIN || d.length > DESCRIPTOR_MAX) {
    throw new Error(`Descriptor harus float[${DESCRIPTOR_MIN}..${DESCRIPTOR_MAX}]`);
  }
  if (!d.every((v) => Number.isFinite(v))) {
    throw new Error('Descriptor mengandung nilai tak hingga.');
  }
}
