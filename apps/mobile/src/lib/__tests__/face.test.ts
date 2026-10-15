import { encode } from 'jpeg-js';
import {
  assertDescriptor,
  cosineDistance,
  cropKeTensor,
  euclideanDistance,
  DESCRIPTOR_MAX,
  DESCRIPTOR_MIN,
  MODEL_INPUT,
} from '../face';

describe('jarak wajah', () => {
  it('cosine: vektor sama berjarak 0, beda ortogonal berjarak 1', () => {
    expect(cosineDistance([1, 0], [1, 0])).toBeCloseTo(0);
    expect(cosineDistance([1, 0], [0, 1])).toBeCloseTo(1);
  });

  it('euclidean: 3-4-5', () => {
    expect(euclideanDistance([0, 0], [3, 4])).toBeCloseTo(5);
  });

  it('descriptor kosong/terlalu pendek ditolak (kontrak server 32..1024)', () => {
    expect(() => assertDescriptor([])).toThrow();
    expect(() => assertDescriptor(new Array(DESCRIPTOR_MIN - 1).fill(0))).toThrow();
    expect(() => assertDescriptor(new Array(DESCRIPTOR_MAX + 1).fill(0))).toThrow();
    expect(() => assertDescriptor(new Array(192).fill(Number.NaN))).toThrow();
    expect(() => assertDescriptor(new Array(192).fill(0.1))).not.toThrow();
    expect(() => assertDescriptor(new Array(512).fill(0.1))).not.toThrow();
  });
});

describe('cropKeTensor', () => {
  it('JPEG 112x112 menjadi tensor ternormalisasi', () => {
    const frame = {
      width: MODEL_INPUT,
      height: MODEL_INPUT,
      data: Buffer.alloc(MODEL_INPUT * MODEL_INPUT * 4, 0),
    };
    // Solid red: R=255, G=0, B=0, A=255.
    for (let i = 0; i < MODEL_INPUT * MODEL_INPUT; i++) {
      frame.data[i * 4] = 255;
      frame.data[i * 4 + 3] = 255;
    }
    const jpeg = encode(frame, 100);
    const base64 = Buffer.from(jpeg.data).toString('base64');
    const t = cropKeTensor(base64);
    expect(t.length).toBe(MODEL_INPUT * MODEL_INPUT * 3);
    // JPEG lossy: allow small tolerance around (255-127.5)/128 and (0-127.5)/128.
    expect(t[0]).toBeGreaterThan(0.9);
    expect(t[1]).toBeLessThan(-0.9);
    expect(t[2]).toBeLessThan(-0.9);
  });

  it('ukuran selain 112x112 ditolak', () => {
    const frame = { width: 64, height: 64, data: Buffer.alloc(64 * 64 * 4, 128) };
    const jpeg = encode(frame, 100);
    const base64 = Buffer.from(jpeg.data).toString('base64');
    expect(() => cropKeTensor(base64)).toThrow();
  });
});
