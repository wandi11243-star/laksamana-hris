import { describe, expect, it } from 'vitest';
import { tanggalDalamCakupan } from './cakupan-tanggal';

describe('cakupan tanggal roster', () => {
  it('memakai daftar tanggal sebagai izin per sel', () => {
    expect(tanggalDalamCakupan(['2026-12-01', '2026-12-03'], '2026-12-01')).toBe(true);
    expect(tanggalDalamCakupan(['2026-12-01', '2026-12-03'], '2026-12-02')).toBe(false);
  });

  it('tetap kompatibel dengan respons backend lama yang belum mengirim allowed_dates', () => {
    expect(tanggalDalamCakupan(undefined, '2026-12-02')).toBe(true);
  });
});
