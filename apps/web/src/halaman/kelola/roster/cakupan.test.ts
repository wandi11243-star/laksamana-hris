import { describe, expect, it } from 'vitest';
import { hitungCakupan } from './cakupan';

describe('hitungCakupan', () => {
  it('counts each work shift by date', () => {
    const shifts = [
      { kode: 'P', libur: false }, { kode: 'S', libur: false }, { kode: 'OFF', libur: true },
    ] as never;
    const hasil = hitungCakupan(['2026-12-14'], ['a', 'b', 'c'], shifts, (u) => u === 'a' || u === 'b' ? { t: 'P', m: '', s: '', n: '' } : { t: 'OFF', m: '', s: '', n: '' });
    expect(hasil[0]?.jumlah).toEqual([{ kode: 'P', jumlah: 2 }, { kode: 'S', jumlah: 0 }]);
  });
});
