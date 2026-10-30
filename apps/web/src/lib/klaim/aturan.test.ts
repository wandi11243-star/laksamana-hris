import { expect, it } from 'vitest';
import { pengaturanBawaan } from '../payroll-store/pengaturan';
import { akumulasiKlaim, bulanRunKlaim, validasiKlaim } from './aturan';

it('wajib struk', () => {
  expect(validasiKlaim({ kategori: 'parkir', nominal: 50000, strukAda: false, tanggal: '2026-11-10' }).lolos).toBe(false);
});

it('terima dalam plafon dengan struk', () => {
  const h = validasiKlaim({ kategori: 'parkir', nominal: 50000, strukAda: true, tanggal: '2026-11-10' });
  expect(h.lolos).toBe(true);
  expect(h.alasan).toBeUndefined();
});

it('tolak kategori tak dikenal', () => {
  expect(
    validasiKlaim({ kategori: 'jajan', nominal: 50000, strukAda: true, tanggal: '2026-11-10' }).alasan,
  ).toMatch(/kategori/i);
});

it('tolak nominal nol atau negatif', () => {
  expect(
    validasiKlaim({ kategori: 'parkir', nominal: 0, strukAda: true, tanggal: '2026-11-10' }).lolos,
  ).toBe(false);
  expect(
    validasiKlaim({ kategori: 'parkir', nominal: -1000, strukAda: true, tanggal: '2026-11-10' }).alasan,
  ).toMatch(/nominal/i);
});

it('tolak melebihi plafon (dummy Rp 3jt)', () => {
  const h = validasiKlaim({ kategori: 'parkir', nominal: 3000000, strukAda: true, tanggal: '2026-11-10' });
  expect(h.lolos).toBe(false);
  expect(h.alasan).toMatch(/plafon/i);
});

it('tolak plafon belum ditetapkan HR', () => {
  const h = validasiKlaim({ kategori: 'bbm', nominal: 50000, strukAda: true, tanggal: '2026-11-10' });
  expect(h.lolos).toBe(false);
  expect(h.alasan).toMatch(/plafon/i);
});

it('plafon khusus per kategori dari pengaturan', () => {
  const cfg = { ...pengaturanBawaan, plafonKlaim: { ...pengaturanBawaan.plafonKlaim, bbm: 500000 } };
  expect(validasiKlaim({ kategori: 'bbm', nominal: 50000, strukAda: true, tanggal: '2026-11-10' }, cfg).lolos).toBe(true);
});

it('tanggal lewat cut-off ikut bulan depan', () => {
  expect(bulanRunKlaim('2026-10-26', 25)).toBe('2026-11');
  expect(bulanRunKlaim('2026-10-25', 25)).toBe('2026-10');
});

it('akumulasi klaim berjalan menambah pemakaian plafon', () => {
  const cfg = { ...pengaturanBawaan, plafonKlaim: { ...pengaturanBawaan.plafonKlaim, bbm: 200000 } };
  expect(akumulasiKlaim('bbm', '2026-11', [])).toBe(0);
  const h = validasiKlaim(
    { kategori: 'bbm', nominal: 150000, strukAda: true, tanggal: '2026-11-10', terpakai: 100000 },
    cfg,
  );
  expect(h.lolos).toBe(false);
  expect(h.alasan).toMatch(/plafon/i);
});
