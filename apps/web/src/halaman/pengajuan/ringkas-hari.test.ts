import { describe, expect, it } from 'vitest';
import { hitungHariKerja, sisaSaldo } from './ringkas-hari';

describe('ringkasan hari cuti', () => {
  it('menghitung hari kerja sambil melewati akhir pekan dan hari libur', () => {
    expect(hitungHariKerja('2026-10-26', '2026-10-30', new Set(['2026-10-29']))).toBe(4);
  });

  it('mengurangi saldo dengan batas minimum nol', () => {
    expect(hitungHariKerja('2026-10-28', '2026-10-30', new Set())).toBe(3);
    expect(sisaSaldo(8, 3)).toBe(5);
    expect(sisaSaldo(2, 3)).toBe(0);
  });
});
