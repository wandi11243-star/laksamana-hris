import { describe, expect, it } from 'vitest';
import {
  assertDescriptor,
  cosineDistance,
  DESCRIPTOR_DIM,
  euclideanDistance,
} from './matematika.js';
import { decodeJpeg, resizeBilinear, toBgrNchw, toRgbNchw } from './piksel.js';
import { decodeLevel, nms, YUNET_STRIDES } from './yunet.js';
import { ALIGN_TEMPLATE, estimateSimilarity, l2Normalize, svd2, warpCrop } from './sface.js';

describe('jarak wajah', () => {
  it('cosine: vektor sama berjarak 0, beda ortogonal berjarak 1', () => {
    expect(cosineDistance([1, 0], [1, 0])).toBeCloseTo(0);
    expect(cosineDistance([1, 0], [0, 1])).toBeCloseTo(1);
  });

  it('euclidean: 3-4-5', () => {
    expect(euclideanDistance([0, 0], [3, 4])).toBeCloseTo(5);
  });

  it('descriptor 128 lolos, pendek/aneh ditolak (kontrak server 32..1024)', () => {
    expect(() => assertDescriptor(new Array(DESCRIPTOR_DIM).fill(0.1))).not.toThrow();
    expect(DESCRIPTOR_DIM).toBe(128);
    expect(() => assertDescriptor(new Array(31).fill(0))).toThrow();
    const nan = new Array(DESCRIPTOR_DIM).fill(0);
    nan[0] = Number.NaN;
    expect(() => assertDescriptor(nan)).toThrow();
  });

  it('l2Normalize menghasilkan norm 1', () => {
    const v = l2Normalize([3, 4, 0]);
    expect(Math.hypot(...v)).toBeCloseTo(1);
    expect(v[0]).toBeCloseTo(0.6);
    expect(v[1]).toBeCloseTo(0.8);
  });
});

describe('svd2', () => {
  it('merekonstruksi H = U S Vt', () => {
    const h = [2, 1, -1, 3];
    const { u, s, vt } = svd2(h[0] ?? 0, h[1] ?? 0, h[2] ?? 0, h[3] ?? 0);
    const r = [
      u[0][0] * s[0] * vt[0][0] + u[0][1] * s[1] * vt[1][0],
      u[0][0] * s[0] * vt[0][1] + u[0][1] * s[1] * vt[1][1],
      u[1][0] * s[0] * vt[0][0] + u[1][1] * s[1] * vt[1][0],
      u[1][0] * s[0] * vt[0][1] + u[1][1] * s[1] * vt[1][1],
    ];
    for (let i = 0; i < 4; i++) expect(r[i] ?? Number.NaN).toBeCloseTo(h[i] ?? Number.NaN, 9);
  });
});

describe('alignment template', () => {
  it('template ke template = identitas', () => {
    const m = estimateSimilarity(ALIGN_TEMPLATE.map((p) => [p[0], p[1]] as [number, number]));
    expect(m.a).toBeCloseTo(1, 6);
    expect(m.b).toBeCloseTo(0, 6);
    expect(m.c).toBeCloseTo(0, 6);
    expect(m.d).toBeCloseTo(1, 6);
    expect(m.tx).toBeCloseTo(0, 4);
    expect(m.ty).toBeCloseTo(0, 4);
  });

  it('memulihkan rotasi+skala+translasi yang diketahui', () => {
    // src = scale 2, rotate 30deg, translate (10, -7) of the template.
    const t = (Math.PI / 180) * 30;
    const k = 2;
    const src = ALIGN_TEMPLATE.map(
      ([x, y]) =>
        [k * (x * Math.cos(t) - y * Math.sin(t)) + 10, k * (x * Math.sin(t) + y * Math.cos(t)) - 7] as [number, number],
    );
    const m = estimateSimilarity(src);
    // Applying M to src must land back on the template.
    let err = 0;
    for (let i = 0; i < 5; i++) {
      const p = src[i];
      const t = ALIGN_TEMPLATE[i];
      if (!p || !t) throw new Error('Template pendek.');
      const px = m.a * p[0] + m.b * p[1] + m.tx;
      const py = m.c * p[0] + m.d * p[1] + m.ty;
      err = Math.max(err, Math.hypot(px - t[0], py - t[1]));
    }
    expect(err).toBeLessThan(1e-6);
  });

  it('warpCrop identitas mempertahankan piksel', () => {
    const w = 8;
    const h = 8;
    const rgb = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      rgb[i * 3] = i;
      rgb[i * 3 + 1] = 255 - i;
      rgb[i * 3 + 2] = 128;
    }
    const out = warpCrop(
      { width: w, height: h, rgb },
      { a: 1, b: 0, tx: 0, ty: 0, c: 0, d: 1 },
      8,
    );
    for (let i = 0; i < w * h * 3; i++) expect(out.rgb[i] ?? Number.NaN).toBeCloseTo(rgb[i] ?? Number.NaN, 6);
  });
});

describe('pixels', () => {
  it('resizeBilinear 2x2 -> 1x1 merata-ratakan', () => {
    const src = {
      width: 2,
      height: 2,
      rgb: new Float32Array([0, 0, 0, 100, 100, 100, 200, 200, 200, 255, 255, 255]),
    };
    const dst = resizeBilinear(src, 1, 1);
    // Center sample of the 2x2 average.
    expect(dst.rgb[0]).toBeCloseTo((0 + 100 + 200 + 255) / 4, 0);
  });

  it('toBgrNchw menukar kanal, toRgbNchw tidak', () => {
    const img = { width: 1, height: 1, rgb: new Float32Array([10, 20, 30]) };
    expect(Array.from(toBgrNchw(img))).toEqual([30, 20, 10]);
    expect(Array.from(toRgbNchw(img))).toEqual([10, 20, 30]);
  });

  it('decodeJpeg menolak string sampah', () => {
    expect(() => decodeJpeg('bukan-base64!!!')).toThrow();
  });
});

describe('yunet decode', () => {
  const stride = YUNET_STRIDES[0] ?? 8;

  function levelSatu(dx: number, dy: number, dw: number, dh: number, cls = 0.99, obj = 0.99) {
    return {
      cls: new Float32Array([cls]),
      obj: new Float32Array([obj]),
      bbox: new Float32Array([dx, dy, dw, dh]),
      kps: new Float32Array(10).fill(0),
    };
  }

  it('satu sel kuat = satu wajah di koordinat yang benar', () => {
    const { cls, obj, bbox, kps } = levelSatu(0.5, -0.25, 0, 0);
    const faces = decodeLevel(cls, obj, bbox, kps, 1, 1, stride, 0.9);
    expect(faces).toHaveLength(1);
    const f = faces[0];
    if (!f) throw new Error('Wajah hilang.');
    // cx = (0+0.5)*8 = 4, cy = (0-0.25)*8 = -2, w = h = 8.
    expect(f.x).toBeCloseTo(4 - 4);
    expect(f.y).toBeCloseTo(-2 - 4);
    expect(f.w).toBeCloseTo(8);
    expect(f.score).toBeCloseTo(Math.sqrt(0.99 * 0.99));
    expect(f.landmarks).toHaveLength(10);
  });

  it('skor di bawah ambang diabaikan', () => {
    const { cls, obj, bbox, kps } = levelSatu(0, 0, 0, 0, 0.5, 0.5);
    expect(decodeLevel(cls, obj, bbox, kps, 1, 1, stride, 0.9)).toHaveLength(0);
  });

  it('nms menekan kotak bertumpuk', () => {
    const a = { x: 0, y: 0, w: 10, h: 10, landmarks: new Array(10).fill(0) as never, score: 0.95 };
    const b = { x: 1, y: 1, w: 10, h: 10, landmarks: new Array(10).fill(0) as never, score: 0.9 };
    const c = { x: 50, y: 50, w: 10, h: 10, landmarks: new Array(10).fill(0) as never, score: 0.8 };
    const keep = nms([b, a, c], 0.3, 5000);
    expect(keep.map((f) => f.score)).toEqual([0.95, 0.8]);
  });
});
