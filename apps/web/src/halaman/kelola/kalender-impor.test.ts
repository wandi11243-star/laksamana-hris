import { describe, expect, it } from 'vitest';
import { cutiBersama2027, liburNasional2027 } from '../../lib/data/libur-2027';
import { buatPratinjau, labelJenisLibur, normalisasiJenis, parseSumber } from './kalender-impor';

describe('impor kalender', () => {
  it('membaca CSV dengan dan tanpa header serta nama berpetik', () => {
    expect(parseSumber('tanggal,nama,jenis\n2027-01-01,"Tahun Baru, Masehi",nasional', 'csv')[0]?.nama).toBe('Tahun Baru, Masehi');
    expect(parseSumber('2027-01-01,"Tahun Baru, Masehi",perusahaan', 'csv')[0]).toMatchObject({ nama: 'Tahun Baru, Masehi', jenis: 'PERUSAHAAN' });
  });

  it('membaca DD/MM/YYYY dan menolak tanggal kalender yang tidak ada', () => {
    expect(parseSumber('01/02/2027,Libur', 'csv')[0]?.tanggal).toBe('2027-02-01');
    expect(parseSumber('2027-02-30,Libur', 'csv')[0]).toMatchObject({ status: 'Dilewati', alasan: 'Tanggal tidak valid' });
  });

  it('melewati tanggal duplikat dan menormalkan jenis', () => {
    const rows = parseSumber('tanggal,nama,jenis\n2027-01-01,A,aneh\n2027-01-01,B,perusahaan', 'csv');
    expect(rows.map((r) => r.status)).toEqual(['Baru', 'Dilewati']);
    expect(rows[1]?.alasan).toBe('Tanggal duplikat di input');
    expect(normalisasiJenis('tidak dikenal')).toBe('NASIONAL');
    expect(normalisasiJenis(' perusahaan ')).toBe('PERUSAHAAN');
  });

  it('mendeteksi tanggal yang sudah ada sebagai Ganti', () => {
    expect(buatPratinjau([{ tanggal: '2027-01-01', nama: 'Baru', jenis: 'NASIONAL' }], [{ tanggal: '2027-01-01', nama: 'Lama', jenis: 'NASIONAL' }])[0]).toMatchObject({ status: 'Ganti', namaLama: 'Lama' });
  });

  it('preset berisi 18 libur nasional dan 8 cuti bersama bertanggal unik', () => {
    const all = [...liburNasional2027, ...cutiBersama2027];
    expect(liburNasional2027).toHaveLength(18);
    expect(cutiBersama2027).toHaveLength(8);
    expect(new Set(all.map((r) => r.tanggal)).size).toBe(all.length);
  });
});

describe('cuti bersama pada impor kalender', () => {
  it('menormalkan variasi tulisan cuti bersama', () => {
    for (const nilai of ['CUTI_BERSAMA', 'cuti bersama', ' Cuti-Bersama ', 'cuti_bersama']) {
      expect(normalisasiJenis(nilai)).toBe('CUTI_BERSAMA');
    }
    expect(normalisasiJenis('Perusahaan')).toBe('PERUSAHAAN');
    expect(normalisasiJenis(undefined)).toBe('NASIONAL');
  });

  it('membaca kolom jenis CSV dan memberi label pratinjau', () => {
    const baris = parseSumber('tanggal,nama,jenis\n2027-03-09,Cuti bersama Idulfitri,cuti bersama', 'csv');
    expect(baris[0]).toMatchObject({ jenis: 'CUTI_BERSAMA', status: 'Baru' });
    expect(labelJenisLibur(baris[0]!.jenis)).toBe('Cuti bersama');
    expect(labelJenisLibur('NASIONAL')).toBe('Nasional');
    expect(labelJenisLibur('PERUSAHAAN')).toBe('Perusahaan');
  });

  it('preset cuti bersama 2027 dikirim sebagai CUTI_BERSAMA', () => {
    expect(cutiBersama2027.every((r) => r.jenis === 'CUTI_BERSAMA')).toBe(true);
  });
});
