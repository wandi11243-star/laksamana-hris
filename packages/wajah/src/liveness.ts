import { resizeBilinear, toBgrNchw, type RgbImage } from './piksel.js';

// Passive liveness (anti-spoofing): MiniFASNetV2 (scale 2.7) and
// MiniFASNetV1SE (scale 4.0) from minivision-ai/Silent-Face-Anti-Spoofing
// (Apache-2.0), exported to ONNX with a softmax head. Each model sees an
// 80x80 BGR crop (0..255, no mean) around the face box, scaled by its own
// factor; class 1 = real. The score is the mean real probability of both,
// the same decision as the reference test.py.

export const LIVENESS_INPUT = 80;
export const LIVENESS_SKALA = [2.7, 4.0] as const;

export interface KotakWajah {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Crop the face box grown by `skala` (shifted, not shrunk, at the photo
 * edges) and resize to 80x80; integer bounds as in the reference CropImage.
 */
export function potongLiveness(foto: RgbImage, kotak: KotakWajah, skala: number): RgbImage {
  const s = Math.min((foto.height - 1) / kotak.h, (foto.width - 1) / kotak.w, skala);
  const lebar = kotak.w * s;
  const tinggi = kotak.h * s;
  const cx = kotak.w / 2 + kotak.x;
  const cy = kotak.h / 2 + kotak.y;
  let kiri = cx - lebar / 2;
  let atas = cy - tinggi / 2;
  let kanan = cx + lebar / 2;
  let bawah = cy + tinggi / 2;
  if (kiri < 0) {
    kanan -= kiri;
    kiri = 0;
  }
  if (atas < 0) {
    bawah -= atas;
    atas = 0;
  }
  if (kanan > foto.width - 1) {
    kiri -= kanan - foto.width + 1;
    kanan = foto.width - 1;
  }
  if (bawah > foto.height - 1) {
    atas -= bawah - foto.height + 1;
    bawah = foto.height - 1;
  }
  const x0 = Math.max(0, Math.trunc(kiri));
  const y0 = Math.max(0, Math.trunc(atas));
  const x1 = Math.min(foto.width - 1, Math.trunc(kanan));
  const y1 = Math.min(foto.height - 1, Math.trunc(bawah));
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const asal = ((y0 + y) * foto.width + x0) * 3;
    rgb.set(foto.rgb.subarray(asal, asal + w * 3), y * w * 3);
  }
  return resizeBilinear({ width: w, height: h, rgb }, LIVENESS_INPUT, LIVENESS_INPUT);
}

/** Model input for one scale: BGR NCHW, 0..255. */
export function masukanLiveness(foto: RgbImage, kotak: KotakWajah, skala: number): Float32Array {
  return toBgrNchw(potongLiveness(foto, kotak, skala));
}
