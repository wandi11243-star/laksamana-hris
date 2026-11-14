import { describe, expect, it } from 'vitest';
import {
  bandingCsv,
  bandingDaftar,
  bandingParalel,
  buatCsvHasil,
  cariNamaKembar,
  periksaCsv,
  ringkasBanding,
  uraiCsvTalenta,
} from './paralel-check';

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

describe('paralel talenta: diagnosa berkas dan ringkasan', () => {
  it('header berbahasa Inggris tidak jadi baris THP 0, tetapi dihitung dilewati', () => {
    const cek = periksaCsv('Employee Name,Net Pay\nKru Dummy,3000000');
    expect(cek.baris).toEqual([{ nama: 'Kru Dummy', thp: 3000000 }]);
    expect(cek.dilewati).toBe(1);
  });

  it('berkas titik koma terdeteksi, kosong terdeteksi', () => {
    expect(periksaCsv('nama;thp\nKru Dummy;3000000')).toMatchObject({ titikKoma: true, kosong: false });
    expect(periksaCsv('  \n')).toMatchObject({ kosong: true, titikKoma: false });
  });

  it('ringkasan menghitung empat jenis hasil', () => {
    const { hasil } = bandingCsv('nama,thp\nA,3000000\nB,3000100\nAsing,1000000', [
      { nama: 'A', thp: 3000000 },
      { nama: 'B', thp: 3000000 },
      { nama: 'Hilang', thp: 2000000 },
    ]);
    expect(ringkasBanding(hasil)).toEqual({ cocok: 1, selisih: 1, tanpaRun: 1, tanpaTalenta: 1 });
  });

  it('nama kembar di csv atau run dilaporkan', () => {
    expect(cariNamaKembar([{ nama: 'Budi', thp: 1 }, { nama: ' budi ', thp: 2 }], [{ nama: 'Siti' }])).toEqual(['Budi']);
    expect(cariNamaKembar([], [{ nama: 'Ani' }, { nama: 'Ani' }])).toEqual(['Ani']);
  });

  it('csv hasil membuat nama berawalan rumus tidak aktif dan mengutip koma', () => {
    const { hasil } = bandingCsv('nama,thp\n"=SUM(A1)",3000000\n"Dua, Nama",3000000', [
      { nama: 'Dua, Nama', thp: 3000000 },
    ]);
    const csv = buatCsvHasil(hasil);
    expect(csv.split('\n')[0]).toBe('nama,thp_hris,thp_talenta,selisih,status');
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('"Dua, Nama",3000000,3000000,0,Cocok');
  });
});
