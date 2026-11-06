import { describe, expect, it } from 'vitest';
import { akumulasiKlaim, validasiKlaim, type PengajuanKlaim } from './aturan';

const plafon = { bbm: 0, parkir: 200000, atk: 0, medis: 0, dinas: 0 };

describe('validasiKlaim', () => {
  it('struk wajib', () => {
    expect(validasiKlaim({ kategori: 'parkir', nominal: 1000, strukAda: false }, plafon).alasan).toMatch(/struk/i);
  });

  it('plafon nol berarti belum ditetapkan', () => {
    expect(validasiKlaim({ kategori: 'bbm', nominal: 1000, strukAda: true }, plafon).alasan).toMatch(/belum ditetapkan/i);
  });

  it('terpakai ikut dihitung terhadap plafon', () => {
    expect(validasiKlaim({ kategori: 'parkir', nominal: 150000, strukAda: true, terpakai: 100000 }, plafon).lolos).toBe(false);
    expect(validasiKlaim({ kategori: 'parkir', nominal: 100000, strukAda: true, terpakai: 100000 }, plafon).lolos).toBe(true);
  });
});

it('akumulasi per kategori dan bulan mengabaikan yang ditolak', () => {
  const dasar: PengajuanKlaim = { id: 'a', kategori: 'parkir', nominal: 1000, tanggal: '2026-11-01', strukNama: 's', adaStruk: true, oleh: 'x', status: 'disetujui', bulan: '2026-11' };
  const items = [dasar, { ...dasar, id: 'b', status: 'ditolak' as const }, { ...dasar, id: 'c', kategori: 'bbm' as const }, { ...dasar, id: 'd', bulan: '2026-12' }];
  expect(akumulasiKlaim('parkir', '2026-11', items)).toBe(1000);
});
