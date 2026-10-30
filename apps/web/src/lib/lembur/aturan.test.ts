import { expect, it } from 'vitest';
import { pengaturanBawaan } from '../payroll-store/pengaturan';
import { bulanRunLembur, hitungJamLembur, validasiLembur } from './aturan';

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
