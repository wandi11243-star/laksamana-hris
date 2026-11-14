import { describe, expect, it } from 'vitest';
import { kekurangan, sisaJadi } from './ringkas-hari';

const dasar = { hari: 3, hari_saldo: 3, tanggal_libur: [], saldo: 8, cukup: true };

describe('ringkasan estimasi hari pengajuan', () => {
  it('menghitung sisa saldo setelah pengajuan', () => {
    expect(sisaJadi(dasar)).toBe(5);
  });

  it('sisa tidak pernah negatif dan kosong bila jenis tanpa saldo', () => {
    expect(sisaJadi({ ...dasar, saldo: 2, cukup: false })).toBe(0);
    expect(sisaJadi({ ...dasar, saldo: null })).toBeNull();
  });

  it('menghitung kekurangan hanya saat saldo tidak cukup', () => {
    expect(kekurangan(dasar)).toBe(0);
    expect(kekurangan({ ...dasar, saldo: 1.5, cukup: false })).toBe(1.5);
  });
});
