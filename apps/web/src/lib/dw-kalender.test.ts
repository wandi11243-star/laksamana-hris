import { describe, expect, it } from 'vitest';
import { geserBulanWib, rentangBulanWib, tanggalKalenderBulan } from './dw-kalender';

describe('kalender DW', () => {
  it('membuat kalender Senin-pertama yang mencakup seluruh bulan', () => {
    const tanggal = tanggalKalenderBulan('2026-10');
    expect(tanggal).toHaveLength(42);
    expect(tanggal[0]).toBe('2026-09-28');
    expect(tanggal[3]).toBe('2026-10-01');
    expect(tanggal[33]).toBe('2026-10-31');
    expect(tanggal[41]).toBe('2026-11-08');
  });

  it('menghitung batas bulan termasuk Februari kabisat', () => {
    expect(rentangBulanWib('2024-02')).toEqual({ dari: '2024-02-01', sampai: '2024-02-29' });
    expect(rentangBulanWib('2026-02')).toEqual({ dari: '2026-02-01', sampai: '2026-02-28' });
  });

  it('menggeser bulan dengan mempertahankan tanggal selama tersedia dan menjepit akhir bulan', () => {
    expect(geserBulanWib('2026-01-31', 1)).toBe('2026-02-28');
    expect(geserBulanWib('2024-01-31', 1)).toBe('2024-02-29');
    expect(geserBulanWib('2026-03-31', -1)).toBe('2026-02-28');
  });
});
