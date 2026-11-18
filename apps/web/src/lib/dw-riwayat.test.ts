import { describe, expect, it } from 'vitest';
import { geserBulan, jamPendek, jenisKoreksiBaris, labelBulan } from './dw-riwayat';

describe('dw-riwayat', () => {
  it('jenis koreksi mengikuti catatan baris', () => {
    expect(jenisKoreksiBaris({ hadir: 'ALFA', absen: null })).toBe('HADIR');
    expect(jenisKoreksiBaris({ hadir: '', absen: null })).toBe('HADIR');
    expect(jenisKoreksiBaris({ hadir: 'HADIR', absen: { masuk: '10:00', pulang: null, lupa_pulang: true } })).toBe('PULANG');
    expect(jenisKoreksiBaris({ hadir: 'TELAT', absen: { masuk: '10:20', pulang: '18:00', lupa_pulang: false } })).toBeNull();
  });

  it('bulan dan jam', () => {
    expect(geserBulan('2026-01', -1)).toBe('2025-12');
    expect(geserBulan('2026-12', 1)).toBe('2027-01');
    expect(labelBulan('2026-11')).toBe('November 2026');
    expect(jamPendek('08:10:00')).toBe('08:10');
    expect(jamPendek(null)).toBe('');
  });
});
