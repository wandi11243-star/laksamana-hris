import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pengaturanBawaan } from '../payroll-store/pengaturan';
import {
  ajukanLembur,
  bulanRunLembur,
  hitungJamLembur,
  jamLemburAktif,
  putuskanLembur,
  tandaiMerah,
  validasiLembur,
} from './aturan';

const cfg = { ...pengaturanBawaan, jabatanEligible: ['kru', 'barista'] };

it('tolak >4 jam', () => {
  expect(validasiLembur({ mulai: '18:00', selesai: '23:00', jabatan: 'kru' }).ditolakAlasan).toMatch(/maks/i);
});

it('terima dalam batas dengan pra-approval', () => {
  const h = validasiLembur({ mulai: '18:00', selesai: '20:00', jabatan: 'kru', praSetuju: true }, cfg);
  expect(h.ditolakAlasan).toBeUndefined();
  expect(h.jam).toBe(2);
});

it('tolak tanpa pra-approval', () => {
  expect(validasiLembur({ mulai: '18:00', selesai: '20:00', jabatan: 'kru' }, cfg).ditolakAlasan).toMatch(
    /persetujuan awal/i,
  );
});

it('tolak jabatan tidak eligible', () => {
  expect(
    validasiLembur({ mulai: '18:00', selesai: '20:00', jabatan: 'manajer', praSetuju: true }, cfg).ditolakAlasan,
  ).toMatch(/eligible/i);
});

it('tolak tanggal merah tanpa flag', () => {
  expect(
    validasiLembur({ mulai: '18:00', selesai: '20:00', jabatan: 'kru', praSetuju: true, tanggalMerah: true }, cfg)
      .ditolakAlasan,
  ).toMatch(/tanggal merah/i);
});

it('hitung jam per blok 15 menit', () => {
  expect(hitungJamLembur('18:00', '20:00')).toBe(2);
  expect(hitungJamLembur('18:07', '20:00')).toBe(1.75);
  expect(hitungJamLembur('20:00', '18:00')).toBe(0);
});

it('tanggal lewat cut-off ikut bulan depan', () => {
  expect(bulanRunLembur('2026-10-26', 25)).toBe('2026-11');
  expect(bulanRunLembur('2026-10-25', 25)).toBe('2026-10');
});

describe('submit kru (C1 + tanggal merah)', () => {
  beforeEach(() => {
    localStorage.removeItem('hris_lembur_v1');
    localStorage.removeItem('hris_payroll_v1');
    localStorage.removeItem('hris_nama');
  });

  const dasar = { tanggal: '2026-10-20', mulai: '18:00', selesai: '20:00', jabatan: 'kru', alasan: 'bantu event' };

  it('tanpa centang pra-setuju → throw persetujuan awal', () => {
    expect(() => ajukanLembur({ ...dasar }, cfg)).toThrow(/persetujuan awal/i);
  });

  it('centang pra-setuju lolos ke antrean', () => {
    const item = ajukanLembur({ ...dasar, praSetuju: true }, cfg);
    expect(item.status).toBe('menunggu-kepala');
  });

  it('tanggal merah tanpa dispensasi → throw saat submit kru', () => {
    expect(() => ajukanLembur({ ...dasar, praSetuju: true, tanggalMerah: true }, cfg)).toThrow(/tanggal merah/i);
  });

  it('re-validasi: setuju di tanggal merah tanpa dispensasi ditolak, dengan dispensasi lolos', () => {
    const item = ajukanLembur({ ...dasar, praSetuju: true }, cfg);
    tandaiMerah(item.id, true);
    expect(() => putuskanLembur(item.id, true, 'kepala')).toThrow(/tanggal merah/i);
    tandaiMerah(item.id, true, true);
    expect(putuskanLembur(item.id, true, 'kepala').status).toBe('menunggu-hr');
    expect(putuskanLembur(item.id, true, 'hr').status).toBe('disetujui');
  });

  it('quota penuh → pesan gagal ramah-UI', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('penuh', 'QuotaExceededError');
    });
    expect(() => ajukanLembur({ ...dasar, praSetuju: true }, cfg)).toThrow(/penyimpanan lokal penuh/i);
    vi.restoreAllMocks();
  });
});

describe('kedaluwarsa off (I5)', () => {
  it('jam lama di luar masa berlaku tak dihitung', () => {
    const items = [
      { bulan: '2026-10', jam: 10, status: 'disetujui' as const },
      { bulan: '2026-05', jam: 10, status: 'disetujui' as const },
    ];
    expect(jamLemburAktif(items, 3, '2026-10')).toBe(10);
    expect(jamLemburAktif(items, 12, '2026-10')).toBe(20);
  });
});
