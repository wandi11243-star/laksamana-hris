import type { RgbImage } from './piksel.js';

// SFace recognition on ONNX Runtime (opencv_zoo, Apache-2.0).
//
// Faithful port of modules/objdetect/src/face_recognize.cpp (OpenCV 4.x):
// alignCrop = similarity (Umeyama) warp of the 5 source landmarks onto the
// standard 112x112 template, INTER_LINEAR; feature input = RGB float NCHW
// 0..255 (blobFromImage scale 1, swapRB); match() L2-normalizes both
// vectors, cosine similarity threshold 0.363 (distance 0.637).

export const SFACE_SIZE = 112;
export const SFACE_DIM = 128;
/** Reference cosine SIMILARITY from the zoo demo (sface.py). */
export const SFACE_REF_COSINE = 0.363;
/** As a DISTANCE (1 - similarity), matching the server's cosine metric. */
export const SFACE_REF_DISTANCE = 1 - SFACE_REF_COSINE;

/** Standard 112x112 template: right eye, left eye, nose, mouth R, mouth L. */
export const ALIGN_TEMPLATE: [number, number][] = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

export interface Similarity {
  a: number;
  b: number;
  tx: number;
  ty: number;
  c: number;
  d: number;
}

/**
 * Umeyama similarity (rotation + uniform scale + translation, src -> dst),
 * following getSimilarityTransformMatrix: demean, covariance/5, 2x2 SVD,
 * reflection guard, scale from singular values and source variance.
 */
export function estimateSimilarity(src: [number, number][]): Similarity {
  if (src.length !== 5) throw new Error('Butuh 5 landmark.');
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dy = 0;
  const ambil = (i: number): { px: number; py: number; qx: number; qy: number } => {
    const p = src[i];
    const t = ALIGN_TEMPLATE[i];
    if (!p || !t) throw new Error('Landmark pendek.');
    return { px: p[0], py: p[1], qx: t[0], qy: t[1] };
  };
  for (let i = 0; i < 5; i++) {
    const { px, py, qx, qy } = ambil(i);
    sx += px;
    sy += py;
    dx += qx;
    dy += qy;
  }
  const srcMean: [number, number] = [sx / 5, sy / 5];
  const dstMean: [number, number] = [dx / 5, dy / 5];
  // Covariance H = dst_demean' * src_demean / 5 (matches A00..A11).
  let h00 = 0;
  let h01 = 0;
  let h10 = 0;
  let h11 = 0;
  let var1 = 0;
  let var2 = 0;
  for (let i = 0; i < 5; i++) {
    const { px: ax, py: ay, qx: bx, qy: by } = ambil(i);
    const px = ax - srcMean[0];
    const py = ay - srcMean[1];
    const qx = bx - dstMean[0];
    const qy = by - dstMean[1];
    h00 += qx * px;
    h01 += qx * py;
    h10 += qy * px;
    h11 += qy * py;
    var1 += px * px;
    var2 += py * py;
  }
  h00 /= 5;
  h01 /= 5;
  h10 /= 5;
  h11 /= 5;
  var1 /= 5;
  var2 /= 5;
  const { u, s, vt } = svd2(h00, h01, h10, h11);
  const detA = h00 * h11 - h01 * h10;
  const d1 = detA < 0 ? -1 : 1;
  // R = U * D * V' with D = diag(1, d1), exactly like the C++ code.
  const r00 = u[0][0] * vt[0][0] + u[0][1] * d1 * vt[1][0];
  const r01 = u[0][0] * vt[0][1] + u[0][1] * d1 * vt[1][1];
  const r10 = u[1][0] * vt[0][0] + u[1][1] * d1 * vt[1][0];
  const r11 = u[1][0] * vt[0][1] + u[1][1] * d1 * vt[1][1];
  const denom = var1 + var2;
  if (!(denom > 1e-12)) throw new Error('Landmark tidak valid.');
  const scale = (s[0] + s[1] * d1) / denom;
  const tsx = r00 * srcMean[0] + r01 * srcMean[1];
  const tsy = r10 * srcMean[0] + r11 * srcMean[1];
  const a = scale * r00;
  const b = scale * r01;
  const c = scale * r10;
  const d = scale * r11;
  return { a, b, tx: dstMean[0] - scale * tsx, ty: dstMean[1] - scale * tsy, c, d };
}

interface Svd2 {
  u: [[number, number], [number, number]];
  s: [number, number];
  vt: [[number, number], [number, number]];
}

/**
 * Closed-form SVD of a 2x2 matrix via the eigen-decomposition of H'H:
 * V columns are the orthonormal eigenvectors (largest first), U = H V / s.
 */
export function svd2(h00: number, h01: number, h10: number, h11: number): Svd2 {
  // E = H'H (symmetric).
  const e00 = h00 * h00 + h10 * h10;
  const e01 = h00 * h01 + h10 * h11;
  const e11 = h01 * h01 + h11 * h11;
  const trace = e00 + e11;
  const det = e00 * e11 - e01 * e01;
  const disc = Math.sqrt(Math.max(0, (trace / 2) * (trace / 2) - det));
  const l1 = trace / 2 + disc;
  const l2 = trace / 2 - disc;
  const s: [number, number] = [Math.sqrt(Math.max(0, l1)), Math.sqrt(Math.max(0, l2))];
  const v1 = eigVec(e00, e01, e11, l1);
  // Second eigenvector: perpendicular (2x2 symmetric => orthogonal pair).
  const v2: [number, number] = [-v1[1], v1[0]];
  const v: [[number, number], [number, number]] = [v1, v2];
  const vt: [[number, number], [number, number]] = [
    [v1[0], v1[1]],
    [v2[0], v2[1]],
  ];
  const u: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  for (let k = 0; k < 2; k++) {
    const sk = s[k] ?? 0;
    const vk = v[k];
    const r0 = u[0];
    const r1 = u[1];
    if (!vk || !r0 || !r1) throw new Error('SVD pendek.');
    if (sk > 1e-12) {
      r0[k] = (h00 * vk[0] + h01 * vk[1]) / sk;
      r1[k] = (h10 * vk[0] + h11 * vk[1]) / sk;
    } else {
      // Degenerate column: orthogonal complement of the other U column.
      const o = 1 - k;
      const a = u[1]?.[o] ?? 0;
      const b = u[0]?.[o] ?? 0;
      r0[k] = -a;
      r1[k] = b;
    }
  }
  return { u, s, vt };
}

function eigVec(e00: number, e01: number, e11: number, lambda: number): [number, number] {
  // Eigenvector of [[e00,e01],[e01,e11]] for eigenvalue lambda.
  let x: number;
  let y: number;
  if (Math.abs(e01) > 1e-12) {
    x = e01;
    y = lambda - e00;
  } else if (Math.abs(lambda - e00) < Math.abs(lambda - e11)) {
    x = 1;
    y = 0;
  } else {
    x = 0;
    y = 1;
  }
  const n = Math.hypot(x, y) || 1;
  return [x / n, y / n];
}

/**
 * Backward-map warp of src onto a 112x112 RGB crop (INTER_LINEAR,
 * border constant 0), equivalent to warpAffine(src, M, (112,112)).
 */
export function warpCrop(src: RgbImage, m: Similarity, size = SFACE_SIZE): RgbImage {
  const det = m.a * m.d - m.b * m.c;
  if (!(Math.abs(det) > 1e-12)) throw new Error('Transformasi tidak valid.');
  // Inverse of [a b tx; c d ty].
  const ia = m.d / det;
  const ib = -m.b / det;
  const itx = (m.b * m.ty - m.d * m.tx) / det;
  const ic = -m.c / det;
  const id = m.a / det;
  const ity = (m.c * m.tx - m.a * m.ty) / det;
  const rgb = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = ia * x + ib * y + itx;
      const gy = ic * x + id * y + ity;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const fx = gx - x0;
      const fy = gy - y0;
      for (let ch = 0; ch < 3; ch++) {
        const p = (px: number, py: number): number => {
          if (px < 0 || py < 0 || px >= src.width || py >= src.height) return 0;
          return src.rgb[(py * src.width + px) * 3 + ch] ?? 0;
        };
        rgb[(y * size + x) * 3 + ch] =
          p(x0, y0) * (1 - fx) * (1 - fy) + p(x0 + 1, y0) * fx * (1 - fy) + p(x0, y0 + 1) * (1 - fx) * fy + p(x0 + 1, y0 + 1) * fx * fy;
      }
    }
  }
  return { width: size, height: size, rgb };
}

/** L2-normalize (idempotent; mirrors match() which normalizes anyway). */
export function l2Normalize(v: number[]): number[] {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n);
  if (!(n > 0)) throw new Error('Vektor kosong.');
  return v.map((x) => x / n);
}
