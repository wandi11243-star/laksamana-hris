import { describe, expect, it } from 'vitest';
import { bandingCsv, bandingDaftar, bandingParalel, uraiCsvTalenta } from './paralel-check';

describe('paralel talenta', () => {
  it('selisih talenta vs hris < 100', () => {
    expect(bandingParalel(3000000, 3000000)).toBe(true);
  });

  it('selisih 99 lolos, 100 gagal', () => {
    expect(bandingParalel(3000000, 3000099)).toBe(true);
    expect(bandingParalel(3000000, 3000100)).toBe(false);
  });

  it('dummy Rp 3jt identik lolos', () => {
    expect(bandingParalel(3_000_000, 3_000_000)).toBe(true);
  });

  it('daftar kosong tidak lolos', () => {
    expect(bandingDaftar([]).lolosSemua).toBe(false);
  });

  it('satu baris gagal menggagalkan semua', () => {
    const { lolosSemua, hasil } = bandingDaftar([
      { kunci: 'a', talenta: 3000000, hris: 3000000 },
      { kunci: 'b', talenta: 3000000, hris: 3000500 },
    ]);
    expect(lolosSemua).toBe(false);
    expect(hasil[1]?.selisih).toBe(500);
  });

  it('csv talenta terbaca lalu cocok dengan run', () => {
    const csv = 'nama,thp\n"Kru Dummy",3000000\nKru Dua,3000050';
    expect(uraiCsvTalenta(csv)).toHaveLength(2);
    const { lolosSemua } = bandingCsv(csv, [
      { nama: 'Kru Dummy', thp: 3000000 },
      { nama: 'Kru Dua', thp: 3000050 },
    ]);
    expect(lolosSemua).toBe(true);
  });

  it('nama talenta tanpa pasangan dilaporkan gagal', () => {
    const { lolosSemua, hasil } = bandingCsv('nama,thp\nOrang Asing,3000000', []);
    expect(lolosSemua).toBe(false);
    expect(hasil[0]?.hilang).toBe('tanpa-run');
  });

  it('kru run yang hilang dari csv menggagalkan eksplisit', () => {
    const { lolosSemua, hasil } = bandingCsv('nama,thp\nKru Ada,3000000', [
      { nama: 'Kru Ada', thp: 3000000 },
      { nama: 'Kru Hilang', thp: 3000000 },
    ]);
    expect(lolosSemua).toBe(false);
    const hilang = hasil.find((h) => h.kunci === 'Kru Hilang');
    expect(hilang?.lolos).toBe(false);
    expect(hilang?.hilang).toBe('tanpa-talenta');
  });

  it('csv kosong lawan run berisi gagal semua eksplisit', () => {
    const { lolosSemua, hasil } = bandingCsv('', [{ nama: 'Kru Dummy', thp: 3000000 }]);
    expect(lolosSemua).toBe(false);
    expect(hasil).toHaveLength(1);
    expect(hasil[0]?.hilang).toBe('tanpa-talenta');
  });

  it('delimiter titik-koma tidak dibaca jadi thp 0 misterius', () => {
    expect(uraiCsvTalenta('nama;thp\nKru Dummy;3000000')).toHaveLength(0);
  });
});
