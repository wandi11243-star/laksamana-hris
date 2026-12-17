import { describe, expect, it } from 'vitest';
import type { BarisTunjangan, StrukturKaryawan } from '@/lib/payroll-api';
import type { KomponenGajiAtur } from '@/lib/payroll/pengaturan';
import {
  aturanCutiDari,
  gajiTerisi,
  inisialisasiForm,
  kelompokLegacy,
  susunTunjanganSimpan,
} from './helpers';
import type { BarisKatalogForm } from './types';

describe('helpers struktur gaji', () => {
  const katalogBawaan: KomponenGajiAtur[] = [
    { kode: 'jabatan', nama: 'Tunjangan Jabatan', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'transport', nama: 'Tunjangan Transport', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'kehadiran', nama: 'Tunjangan Kehadiran', aktif: true, dibayarSaat: [] },
  ];

  it('gajiTerisi: baris yang hanya berisi bank atau PTKP tetap belum diisi', () => {
    const baris = (pokok: number, tunjangan: BarisTunjangan[] = []) =>
      ({ struktur: { pokok }, tunjangan, bank: 'BRI', rekening: '1', npwp: '', ptkp: 'K/1', probation: false }) as unknown as StrukturKaryawan;
    expect(gajiTerisi(undefined)).toBe(false);
    expect(gajiTerisi(baris(0))).toBe(false);
    expect(gajiTerisi(baris(1000))).toBe(true);
    expect(gajiTerisi(baris(0, [{ nama: 'Makan', nominal: 0, tarifHarian: 20000, kenaPajak: false, kenaBpjs: false }]))).toBe(true);
  });

  it('aturanCutiDari mengembalikan "Hanya saat hadir" jika kosong', () => {
    expect(aturanCutiDari([])).toBe('Hanya saat hadir');
    expect(aturanCutiDari(undefined)).toBe('Hanya saat hadir');
  });

  it('kelompokLegacy memetakan nama baris lama ke kelompok server', () => {
    expect(kelompokLegacy('Tunjangan Jabatan')).toBe('jabatan');
    expect(kelompokLegacy('Uang Bensin')).toBe('transport');
    expect(kelompokLegacy('Klaim BBM Operasional')).toBe('transport');
    expect(kelompokLegacy('Uang Parkir')).toBe('transport');
    expect(kelompokLegacy('Perjalanan Dinas')).toBe('transport');
    expect(kelompokLegacy('TJ Kehadiran')).toBe('kehadiran');
    expect(kelompokLegacy('Uang Hadir')).toBe('kehadiran');
    expect(kelompokLegacy('Uang Makan')).toBe('makan');
    expect(kelompokLegacy('Meal Allowance')).toBe('makan');
    expect(kelompokLegacy('Konsumsi')).toBe('makan');
    expect(kelompokLegacy('Tunjangan Loyalitas')).toBeNull();
  });

  describe('Butir 1: Tarif makan 0', () => {
    it('susunTunjanganSimpan menyimpan tarifMakan 0 sebagai tarifHarian: 0', () => {
      const formTunjangan: BarisKatalogForm[] = [];
      const awal: BarisTunjangan[] = [
        { kode: 'makan', nama: 'Uang makan', nominal: 0, tarifHarian: 25000, kenaPajak: true, kenaBpjs: false },
      ];

      const hasil = susunTunjanganSimpan(formTunjangan, 0, awal);
      const makan = hasil.find((t) => t.kode === 'makan');
      expect(makan).toBeDefined();
      expect(makan?.tarifHarian).toBe(0);
      expect(makan?.nominal).toBe(0);
      expect(makan?.kenaPajak).toBe(true);
      expect(makan?.kenaBpjs).toBe(false);
    });

    it('susunTunjanganSimpan dengan tarifMakan null mereset tarifHarian ke null jika ada makan awal', () => {
      const formTunjangan: BarisKatalogForm[] = [];
      const awal: BarisTunjangan[] = [
        { kode: 'makan', nama: 'Uang makan', nominal: 0, tarifHarian: 25000, kenaPajak: true, kenaBpjs: false },
      ];

      const hasil = susunTunjanganSimpan(formTunjangan, null, awal);
      const makan = hasil.find((t) => t.kode === 'makan');
      expect(makan).toBeDefined();
      expect(makan?.tarifHarian).toBeNull();
      expect(makan?.kenaPajak).toBe(true);
      expect(makan?.kenaBpjs).toBe(false);
    });
  });

  describe('Butir 2: Baris lama jabatan, transport, kehadiran', () => {
    it('inisialisasiForm tidak menampilkan slot kosong katalog jika ada baris lama yang cocok', () => {
      const struktur: StrukturKaryawan = {
        struktur: { pokok: 3000000, tunjanganJabatan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganTransport: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganMakan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganKehadiran: { nilai: 0, kenaPajak: true, kenaBpjs: true }, kategoriTer: 'A' },
        tunjangan: [
          { nama: 'Tunjangan Jabatan Manajer', nominal: 1000000, kenaPajak: true, kenaBpjs: true },
          { nama: 'BBM Lapangan', nominal: 300000, kenaPajak: false, kenaBpjs: false },
          { nama: 'Insentif Hadir', nominal: 200000, kenaPajak: true, kenaBpjs: false },
          { nama: 'Bonus Khusus', nominal: 500000, kenaPajak: true, kenaBpjs: true }, // tak dikenal
        ],
        bank: 'BCA',
        rekening: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      };

      const res = inisialisasiForm(struktur, katalogBawaan, 'BCA');

      // Pastikan slot katalog jabatan, transport, kehadiran TIDAK muncul sebagai slot baru bernominal 0
      const slotKatalogBaru = res.tunjangan.filter((t) => t.baru);
      expect(slotKatalogBaru).toHaveLength(0);

      // Baris lamanya tampil dengan nama dan nominal asli, serta tanpa kode
      const jabat = res.tunjangan.find((t) => t.nama === 'Tunjangan Jabatan Manajer');
      expect(jabat).toBeDefined();
      expect(jabat?.kode).toBeUndefined();
      expect(jabat?.nominal).toBe(1000000);

      const bbm = res.tunjangan.find((t) => t.nama === 'BBM Lapangan');
      expect(bbm).toBeDefined();
      expect(bbm?.kode).toBeUndefined();
      expect(bbm?.nominal).toBe(300000);

      const hadir = res.tunjangan.find((t) => t.nama === 'Insentif Hadir');
      expect(hadir).toBeDefined();
      expect(hadir?.kode).toBeUndefined();
      expect(hadir?.nominal).toBe(200000);

      // Baris tak dikenal tetap tampil
      const bonus = res.tunjangan.find((t) => t.nama === 'Bonus Khusus');
      expect(bonus).toBeDefined();
      expect(bonus?.nominal).toBe(500000);

      // Saat disimpan, baris tersebut tetap tanpa kode
      const disimpan = susunTunjanganSimpan(res.tunjangan, res.tarifMakan, struktur.tunjangan);
      const jabatSimpan = disimpan.find((t) => t.nama === 'Tunjangan Jabatan Manajer');
      expect(jabatSimpan?.kode).toBeUndefined();
      const bbmSimpan = disimpan.find((t) => t.nama === 'BBM Lapangan');
      expect(bbmSimpan?.kode).toBeUndefined();
      const hadirSimpan = disimpan.find((t) => t.nama === 'Insentif Hadir');
      expect(hadirSimpan?.kode).toBeUndefined();
    });
  });

  describe('Butir 3: Baris lama uang makan', () => {
    it('kasus a: baris lama makan nominal 0 disembunyikan dari form dan dikirim utuh saat simpan jika tarif harian kosong', () => {
      const struktur: StrukturKaryawan = {
        struktur: { pokok: 3000000, tunjanganJabatan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganTransport: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganMakan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganKehadiran: { nilai: 0, kenaPajak: true, kenaBpjs: true }, kategoriTer: 'A' },
        tunjangan: [
          { nama: 'Uang makan kru', nominal: 0, kenaPajak: true, kenaBpjs: false },
        ],
        bank: 'BCA',
        rekening: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      };

      const res = inisialisasiForm(struktur, katalogBawaan, 'BCA');
      // Sembunyikan dari form
      expect(res.tunjangan.find((t) => t.nama === 'Uang makan kru')).toBeUndefined();
      expect(res.tarifMakan).toBeNull();

      // Saat disimpan tanpa tarif harian: dikirim utuh tanpa kode
      const disimpan = susunTunjanganSimpan(res.tunjangan, null, struktur.tunjangan);
      const makanLama = disimpan.find((t) => t.nama === 'Uang makan kru');
      expect(makanLama).toBeDefined();
      expect(makanLama?.nominal).toBe(0);
      expect(makanLama?.kenaPajak).toBe(true);
      expect(makanLama?.kenaBpjs).toBe(false);
      expect(makanLama?.kode).toBeUndefined();
    });

    it('kasus b: baris lama makan nominal 0 diganti kode makan saat diisi tarif harian dengan bendera sama', () => {
      const struktur: StrukturKaryawan = {
        struktur: { pokok: 3000000, tunjanganJabatan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganTransport: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganMakan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganKehadiran: { nilai: 0, kenaPajak: true, kenaBpjs: true }, kategoriTer: 'A' },
        tunjangan: [
          { nama: 'Uang makan kru', nominal: 0, kenaPajak: true, kenaBpjs: false },
        ],
        bank: 'BCA',
        rekening: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      };

      const res = inisialisasiForm(struktur, katalogBawaan, 'BCA');

      // HR mengisi tarif 20000
      const disimpan = susunTunjanganSimpan(res.tunjangan, 20000, struktur.tunjangan);
      expect(disimpan.find((t) => t.nama === 'Uang makan kru')).toBeUndefined();

      const makanBaru = disimpan.find((t) => t.kode === 'makan');
      expect(makanBaru).toBeDefined();
      expect(makanBaru?.tarifHarian).toBe(20000);
      expect(makanBaru?.kenaPajak).toBe(true);
      expect(makanBaru?.kenaBpjs).toBe(false);
    });

    it('kasus c: baris lama Voucher Makan nominal > 0 tetap tampil dengan catatan singkat', () => {
      const struktur: StrukturKaryawan = {
        struktur: { pokok: 3000000, tunjanganJabatan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganTransport: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganMakan: { nilai: 0, kenaPajak: true, kenaBpjs: true }, tunjanganKehadiran: { nilai: 0, kenaPajak: true, kenaBpjs: true }, kategoriTer: 'A' },
        tunjangan: [
          { nama: 'Voucher Makan Kru', nominal: 150000, kenaPajak: false, kenaBpjs: false },
        ],
        bank: 'BCA',
        rekening: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      };

      const res = inisialisasiForm(struktur, katalogBawaan, 'BCA');
      const vm = res.tunjangan.find((t) => t.nama === 'Voucher Makan Kru');
      expect(vm).toBeDefined();
      expect(vm?.nominal).toBe(150000);
      expect(vm?.catatan).toBe(
        'Tidak ikut dibayar selama belum memakai komponen katalog. Pindahkan ke komponen yang sesuai.',
      );

      // Saat disimpan tetap ikut tersimpan tanpa kode
      const disimpan = susunTunjanganSimpan(res.tunjangan, null, struktur.tunjangan);
      const vmSimpan = disimpan.find((t) => t.nama === 'Voucher Makan Kru');
      expect(vmSimpan).toBeDefined();
      expect(vmSimpan?.nominal).toBe(150000);
      expect(vmSimpan?.kode).toBeUndefined();
    });
  });
});
