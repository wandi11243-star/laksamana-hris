import { beforeEach, expect, it } from 'vitest';
import { pengaturanBawaan } from '../payroll-store/pengaturan';
import { ajukanKlaim, akumulasiKlaim, bulanRunKlaim, daftarKlaim, putuskanKlaim, validasiKlaim } from './aturan';

beforeEach(() => {
  localStorage.removeItem('hris_klaim_v1');
  localStorage.removeItem('hris_payroll_v1');
});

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

it('submit ganda kunci sama tidak menduplikasi; putusan ganda ditolak', () => {
  const cfg = { ...pengaturanBawaan, plafonKlaim: { ...pengaturanBawaan.plafonKlaim, parkir: 200000 } };
  const masuk = { kategori: 'parkir', nominal: 50000, tanggal: '2026-11-10', strukNama: 'struk.jpg' };
  const a = ajukanKlaim(masuk, cfg, { idempotencyKey: 'klaim-1' });
  const b = ajukanKlaim(masuk, cfg, { idempotencyKey: 'klaim-1' });
  expect(b.id).toBe(a.id);
  expect(daftarKlaim()).toHaveLength(1);
  putuskanKlaim(a.id, true, 'kepala');
  expect(() => putuskanKlaim(a.id, true, 'kepala')).toThrow(/lewat tahap/i);
});
