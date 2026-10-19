import { describe, expect, it } from 'vitest';
import { arahWajah, type ArahPose } from './arah.js';
import type { Landmark5 } from './yunet.js';

// Eyes at x=100 (right) and x=200 (left); only the nose x moves.
function landmark(hidungX: number): Landmark5 {
  return [100, 100, 200, 100, hidungX, 150, 120, 200, 180, 200];
}

describe('arahWajah', () => {
  const kasus: Array<[number, ArahPose]> = [
    [150, 'lurus'],
    [140, 'lurus'],
    [160, 'lurus'],
    [139, 'kanan'],
    [100, 'kanan'],
    [161, 'kiri'],
    [200, 'kiri'],
  ];
  for (const [x, arah] of kasus) {
    it(`hidung x=${x} dibaca ${arah}`, () => {
      expect(arahWajah(landmark(x))).toBe(arah);
    });
  }

  it('bentang rusak tidak menghakimi', () => {
    expect(arahWajah([200, 100, 100, 100, 150, 150, 120, 200, 180, 200])).toBe('lurus');
  });
});
