import { describe, expect, it } from 'vitest';
import type { PengaturanPayroll } from '../payroll-store/pengaturan';
import {
  bulatkanRatusan,
  dasarPerJam,
  hitungGaji,
  hitungTHR,
  overtimeLeave,
  tarifLemburFlat,
  type HitungInput,
} from './hitung';

describe('payroll dummy', () => {
  it('flat lembur 2 jam = 20000', () => {
    expect(tarifLemburFlat(2)).toBe(20000);
  });
  it('dasar per jam 3000000/173', () => {
    expect(dasarPerJam(3000000)).toBeCloseTo(17341, 0);
  });
  it('10 jam = 1 off', () => {
    expect(overtimeLeave(10)).toBe(1);
  });
  it('THR 6 bulan = 1500000', () => {
    expect(hitungTHR(3000000, 6)).toBe(1500000);
  });
  it('bulatkan 3299850 ke ratusan', () => {
    // Brief wrote 3300000, but nearest-hundred of 3299850 is 3299900
    // (3300000 would be nearest-thousand, colliding with mode 'ribu' and
    // breaking the Task 8 <Rp 100 Talenta tolerance). Corrected with note.
    expect(bulatkanRatusan(3299850)).toBe(3299900);
  });
});

// Dummy crew only (Rp 3.000.000 slip figure): pokok 2.000.000 +
// jabatan 400.000 + transport 300.000 + makan 200.000 + kehadiran 100.000.
function pengaturanUji(terPersen: number): PengaturanPayroll {
  return {
    tarifLemburJam: 10000,
    maksLemburJamHari: 4,
    pembagiJam: 173,
    overtimeLeaveJam: 10,
    overtimeLeaveBerlakuBulan: 3,
    cutOffTanggal: 25,
    pembulatan: 'tanpa',
    thrHMinus: 7,
    bankUtama: 'BCA',
    formatFileBank: 'csv',
    plafonKlaim: { bbm: 0, parkir: 200000, atk: 0, medis: 0, dinas: 0 },
    dendaProbation: { aktif: true, telatPerKejadian: 50000, alpaPerHari: 100000 },
    jabatanEligible: ['kru'],
    terPerTahun: [
      {
        tahun: 2026,
        baris: [
          { kategori: 'A', penghasilanSampai: 10000000, tarifPersen: terPersen },
          { kategori: 'B', penghasilanSampai: 10000000, tarifPersen: terPersen },
          { kategori: 'C', penghasilanSampai: 10000000, tarifPersen: terPersen },
        ],
      },
    ],
    bpjsPerTahun: [
      {
        tahun: 2026,
        kesehatanPersenKaryawan: 1,
        kesehatanPersenPerusahaan: 4,
        batasUpahKesehatan: 12000000,
        jhtPersenKaryawan: 2,
        jhtPersenPerusahaan: 3.7,
        jpPersenKaryawan: 1,
        jpPersenPerusahaan: 2,
        batasUpahJp: 10547400,
        jkkPersenPerusahaan: 0.24,
        jkmPersenPerusahaan: 0.3,
      },
    ],
  };
}

function inputUji(): HitungInput {
  return {
    pokok: 2000000,
    tunjanganJabatan: { nilai: 400000, kenaPajak: true, kenaBpjs: true },
    tunjanganTransport: { nilai: 300000, kenaPajak: true, kenaBpjs: true },
    tunjanganMakan: { nilai: 200000, kenaPajak: true, kenaBpjs: true },
    tunjanganKehadiran: { nilai: 100000, kenaPajak: true, kenaBpjs: true },
    kategoriTer: 'A',
    hadir: 26,
    hariKerja: 26,
    lemburJam: 0,
    klaimDisetujui: 0,
    alpaHari: 0,
    sakitHari: 0,
    telatKali: 0,
    statusKaryawan: 'tetap',
    rapel: 0,
    bulan: '2026-11',
    tahun: 2026,
  };
}

describe('hitungGaji net-up', () => {
  it('tunjangan pajak menutup PPh TER sehingga THP = angka slip', () => {
    const slip = hitungGaji(inputUji(), pengaturanUji(5));
    // Taxable gross 3.000.000 x 5% = 150.000 borne by company.
    expect(slip.tunjanganPajak).toBe(150000);
    expect(slip.pphTer).toBe(150000);
    // THP = slip + tax allowance - employee BPJS (1%+2%+1% of 3.000.000).
    expect(slip.bpjsKaryawan.total).toBe(120000);
    expect(slip.thp).toBe(3000000 + 150000 - 120000);
  });

  it('denda telat hanya untuk probation', () => {
    const tetap = hitungGaji({ ...inputUji(), telatKali: 2 }, pengaturanUji(0));
    expect(tetap.dendaTelat).toBe(0);
    const probation = hitungGaji(
      { ...inputUji(), telatKali: 2, statusKaryawan: 'probation' },
      pengaturanUji(0),
    );
    expect(probation.dendaTelat).toBe(100000);
  });

  it('alpa memotong upah harian + denda probation', () => {
    const slip = hitungGaji(
      { ...inputUji(), alpaHari: 1, hadir: 25, statusKaryawan: 'probation' },
      pengaturanUji(0),
    );
    expect(slip.potonganAlpa).toBeGreaterThan(0);
    expect(slip.dendaAlpa).toBe(100000);
  });

  it('makan digabung ke transport pada slip', () => {
    const slip = hitungGaji(inputUji(), pengaturanUji(0));
    expect(slip.transportMakan).toBe(500000);
  });
});
