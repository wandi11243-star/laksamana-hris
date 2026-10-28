import { describe, expect, it, vi } from 'vitest';
import { hariIniWib } from '../../lib/tanggal-wib';
import { bulanSasaran, dalamJendelaBeranda, statusKelengkapan, urutPersenTerendah } from './roster-kelengkapan';
import type { RosterRingkasanDivisi } from '@laksamana/api';

const divisi = (kode: string, persen: number): RosterRingkasanDivisi => ({
  divisi_id: kode, divisi: kode, kode, kepala: [], kru: 1, sel_wajib: 31,
  sel_terisi: persen, persen, sel_kosong: 31 - persen, simpan_terakhir: null,
  selesai: null, peringatan: 0,
});

describe('roster-kelengkapan', () => {
  it('memilih bulan aktif sebelum tanggal mulai dan bulan depan sejak tanggal mulai', () => {
    expect(bulanSasaran('2026-10-19', 20)).toBe('2026-10');
    expect(bulanSasaran('2026-10-20', 20)).toBe('2026-11');
    expect(bulanSasaran('2026-12-28', 28)).toBe('2027-01');
  });

  it('membatasi kartu HR pada hari mulai sampai tanggal tujuh bulan berikutnya', () => {
    expect(dalamJendelaBeranda('2026-10-19', 20)).toBe(false);
    expect(dalamJendelaBeranda('2026-10-20', 20)).toBe(true);
    expect(dalamJendelaBeranda('2026-11-07', 20)).toBe(true);
    expect(dalamJendelaBeranda('2026-11-08', 20)).toBe(false);
  });

  it('menampilkan status tenggat dan urut dari persentase terendah', () => {
    const a = divisi('A', 40);
    expect(statusKelengkapan(a, '2026-10-31', '2026-11-01')).toBe('Lewat tenggat');
    expect(statusKelengkapan({ ...a, selesai: { at: 0, oleh_id: 'u1', oleh: 'Rina' } }, '2026-10-31', '2026-11-01')).toBe('Selesai dicek oleh Rina');
    expect(urutPersenTerendah([divisi('B', 80), a]).map((d) => d.kode)).toEqual(['A', 'B']);
  });

  it('memakai tanggal WIB walau jam perangkat di zona lain (batas tengah malam)', () => {
    vi.useFakeTimers();
    try {
      // 2026-10-20 00:30 WIB = 2026-10-19 17:30 UTC: bulan depan sudah
      // terbuka menurut WIB walau kalender UTC masih tanggal 19.
      vi.setSystemTime(new Date('2026-10-19T17:30:00Z'));
      expect(hariIniWib()).toBe('2026-10-20');
      expect(bulanSasaran(hariIniWib(), 20)).toBe('2026-11');
      expect(dalamJendelaBeranda(hariIniWib(), 20)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
