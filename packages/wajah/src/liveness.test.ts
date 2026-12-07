import { describe, expect, it } from 'vitest';
import { LIVENESS_INPUT, potongLiveness } from './liveness.js';

function foto(w: number, h: number) {
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) rgb[i * 3] = i % w;
  return { width: w, height: h, rgb };
}

describe('potongLiveness', () => {
  it('selalu 80x80', () => {
    const p = potongLiveness(foto(480, 640), { x: 180, y: 200, w: 120, h: 150 }, 2.7);
    expect(p.width).toBe(LIVENESS_INPUT);
    expect(p.height).toBe(LIVENESS_INPUT);
  });

  it('kotak di tepi digeser masuk, bukan dipotong keluar foto', () => {
    // Box at the left edge grown 4x: the crop starts at x=0.
    const p = potongLiveness(foto(480, 640), { x: 0, y: 200, w: 100, h: 120 }, 4);
    expect(p.rgb[0]).toBeLessThan(10);
  });

  it('skala dibatasi ukuran foto', () => {
    const p = potongLiveness(foto(100, 100), { x: 40, y: 40, w: 50, h: 50 }, 4);
    expect(p.width).toBe(80);
  });
});
