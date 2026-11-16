import { describe, expect, it } from 'vitest';
import { hitungJamLembur, jamLemburAktif, tanggalMerahDariKalender, validasiLembur } from './aturan';

describe('validasiLembur', () => {
  it('tolak melewati batas jam per hari', () => {
    expect(validasiLembur({ mulai: '18:00', selesai: '23:00', praSetuju: true }, 4).ditolakAlasan).toMatch(/maks/i);
  });

  it('terima dalam batas dengan persetujuan awal', () => {
    const h = validasiLembur({ mulai: '18:00', selesai: '20:00', praSetuju: true }, 4);
    expect(h.ditolakAlasan).toBeUndefined();
    expect(h.jam).toBe(2);
  });

  it('tolak tanpa persetujuan awal', () => {
    expect(validasiLembur({ mulai: '18:00', selesai: '20:00' }, 4).ditolakAlasan).toMatch(/persetujuan awal/i);
  });

  it('tanggal merah butuh dispensasi', () => {
    const dasar = { mulai: '18:00', selesai: '20:00', praSetuju: true, tanggalMerah: true };
    expect(validasiLembur(dasar, 4).ditolakAlasan).toMatch(/dispensasi/i);
    expect(validasiLembur({ ...dasar, dispensasi: true }, 4).ditolakAlasan).toBeUndefined();
  });
});

describe('perhitungan', () => {
  it('pembulatan jam sama dengan server', () => {
    expect(hitungJamLembur('18:07', '20:00')).toBe(1.88);
  });

  it('jam di luar masa berlaku tidak dihitung', () => {
    const items = [
      { bulan: '2026-07', jam: 5, status: 'disetujui' as const },
      { bulan: '2026-10', jam: 3, status: 'disetujui' as const },
      { bulan: '2026-11', jam: 2, status: 'ditolak' as const },
    ];
    expect(jamLemburAktif(items, 3, '2026-11')).toBe(3);
  });
});

describe('tanggalMerahDariKalender', () => {
  it('menandai baris nasional dan perusahaan, bukan cuti bersama', () => {
    const merah = tanggalMerahDariKalender([
      { tanggal: '2026-11-10', jenis: 'NASIONAL' },
      { tanggal: '2026-11-20', jenis: 'PERUSAHAAN' },
      { tanggal: '2026-11-23', jenis: 'CUTI_BERSAMA' },
    ]);
    expect(merah.has('2026-11-10')).toBe(true);
    expect(merah.has('2026-11-20')).toBe(true);
    expect(merah.has('2026-11-21')).toBe(false);
    expect(merah.has('2026-11-23')).toBe(false);
  });

  it('tanpa baris kalender tidak ada tanggal merah', () => {
    expect(tanggalMerahDariKalender([]).size).toBe(0);
  });
});
