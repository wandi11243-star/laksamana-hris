// Pure payroll engine: salary math only, no fetch/localStorage. Every
// business number arrives via PengaturanPayroll (Task 0); standalone helpers
// below keep documented defaults only so single-argument calls stay valid,
// while hitungGaji always forwards the configured values.

import type { Pembulatan, PengaturanPayroll } from '../payroll-store/pengaturan';
import { hitungBpjsKaryawan, hitungBpjsPerusahaan, type BiayaBpjs } from './bpjs';
import { tabelBpjs, tabelTer } from './tabel';
import { adalahBulanDesember, hitungPphTer } from './ter';

// One allowance with its tax/BPJS matrix flags (A3: all taxable and
// BPJS-liable by default; HR may untick per component in Task 3).
export interface KomponenGaji {
  nilai: number;
  kenaPajak: boolean;
  kenaBpjs: boolean;
}

export type StatusKaryawan = 'probation' | 'tetap';

// Itemized base salary (A1): basic pay + position/transport/meal/attendance.
export interface StrukturGaji {
  pokok: number;
  tunjanganJabatan: KomponenGaji;
  tunjanganTransport: KomponenGaji;
  tunjanganMakan: KomponenGaji;
  tunjanganKehadiran: KomponenGaji;
  kategoriTer: 'A' | 'B' | 'C';
}

export interface HitungInput extends StrukturGaji {
  hadir: number;
  hariKerja: number;
  lemburJam: number;
  klaimDisetujui: number;
  alpaHari: number;
  sakitHari: number;
  telatKali: number;
  // Paid-day basis override for mid-month joiners (E2); defaults to hadir.
  prorataHari?: number;
  statusKaryawan: StatusKaryawan;
  // Correction carried from a locked prior run; never edits history (F2).
  rapel: number;
  bulan: string; // YYYY-MM
  tahun: number; // versioned table year
  // Months of service when THR is paid in this run; absent = no THR (D3).
  thrBulanKerja?: number;
}

export interface SlipHitung {
  pokok: number;
  tunjanganJabatan: number;
  // Meal merged into transport on the slip (A4).
  transportMakan: number;
  tunjanganKehadiran: number;
  lembur: number;
  thr: number;
  rapel: number;
  tunjanganPajak: number;
  klaim: number;
  brutoPajak: number;
  upahBpjs: number;
  pphTer: number;
  bpjsKaryawan: { kesehatan: number; jht: number; jp: number; total: number };
  bpjsPerusahaan: BiayaBpjs;
  potonganAlpa: number;
  potonganSakit: number;
  dendaTelat: number;
  dendaAlpa: number;
  thp: number;
  adalahDesember: boolean;
  faktorProrata: number;
}

// Flat overtime pay (B1): the /173 base below is audit-only, never the payout.
export function tarifLemburFlat(jam: number, tarifPerJam = 10000): number {
  return Math.max(0, jam) * Math.max(0, tarifPerJam);
}

// Hourly base for audit/validation only (B2).
export function dasarPerJam(gajiSebulan: number, pembagi = 173): number {
  if (!(pembagi > 0)) return 0;
  return Math.max(0, gajiSebulan) / pembagi;
}

// Earned leave days from accumulated overtime (B1).
export function overtimeLeave(jamAkumulasi: number, ambangJam = 10): number {
  if (!(ambangJam > 0)) return 0;
  return Math.floor(Math.max(0, jamAkumulasi) / ambangJam);
}

export function bulatkanRatusan(n: number): number {
  return Math.round(n / 100) * 100;
}

export function bulatkan(n: number, mode: Pembulatan): number {
  if (mode === 'ribu') return Math.round(n / 1000) * 1000;
  if (mode === 'ratusan') return bulatkanRatusan(n);
  return Math.round(n);
}

// Proportional THR for months of service, capped at one full salary (D3,
// disbursed H- per pengaturan.thrHMinus at run level).
export function hitungTHR(gaji: number, bulanKerja: number): number {
  const bulan = Math.min(12, Math.max(0, bulanKerja));
  return Math.round((Math.max(0, gaji) * bulan) / 12);
}

// Cut-off gate (E1): period YYYY-MM runs from the 26th of the previous
// month through cutOffTanggal; later dates belong to the next run.
export function dalamPeriodeCutOff(tanggalISO: string, bulan: string, cutOffTanggal: number): boolean {
  const [tahun, mon] = bulan.split('-').map(Number);
  if (!tahun || !mon) return false;
  const awal = new Date(Date.UTC(tahun, mon - 2, cutOffTanggal + 1));
  const akhir = new Date(Date.UTC(tahun, mon - 1, cutOffTanggal + 1));
  const t = new Date(`${tanggalISO}T00:00:00Z`);
  return t >= awal && t < akhir;
}

function rupiah(n: number): number {
  return Math.round(Math.max(0, n));
}

export function hitungGaji(input: HitungInput, pengaturan: PengaturanPayroll): SlipHitung {
  const tunjangan = [
    input.tunjanganJabatan,
    input.tunjanganTransport,
    input.tunjanganMakan,
    input.tunjanganKehadiran,
  ];
  const gajiSebulan = Math.max(0, input.pokok) + tunjangan.reduce((a, t) => a + Math.max(0, t.nilai), 0);

  // Workday proration (E2): paid fraction of scheduled days.
  const hariKerja = Math.max(0, input.hariKerja);
  const hariDibayar = Math.min(Math.max(0, input.prorataHari ?? input.hadir), hariKerja);
  const faktorProrata = hariKerja > 0 ? hariDibayar / hariKerja : 0;

  const pokok = rupiah(input.pokok * faktorProrata);
  const skala = (k: KomponenGaji): number => rupiah(k.nilai * faktorProrata);
  const tunjanganJabatan = skala(input.tunjanganJabatan);
  const transportMakan = skala(input.tunjanganTransport) + skala(input.tunjanganMakan);
  const tunjanganKehadiran = skala(input.tunjanganKehadiran);

  const pajak = (k: KomponenGaji): number => (k.kenaPajak ? skala(k) : 0);
  const bpjs = (k: KomponenGaji): number => (k.kenaBpjs ? skala(k) : 0);
  const brutoTunjangan = tunjangan.reduce((a, t) => a + pajak(t), 0);
  const upahTunjangan = tunjangan.reduce((a, t) => a + bpjs(t), 0);

  const lembur = rupiah(tarifLemburFlat(input.lemburJam, pengaturan.tarifLemburJam));
  const thr = input.thrBulanKerja === undefined ? 0 : hitungTHR(gajiSebulan, input.thrBulanKerja);
  const rapel = Math.round(input.rapel);
  const klaim = rupiah(input.klaimDisetujui);

  // Net method (A2): allowance equals PPh TER so take-home matches the slip.
  const brutoPajak = pokok + brutoTunjangan + lembur + thr + rapel;
  const pphTer = hitungPphTer(brutoPajak, input.kategoriTer, tabelTer(pengaturan, input.tahun).baris);
  const tunjanganPajak = pphTer;

  const upahBpjs = pokok + upahTunjangan;
  const tabel = tabelBpjs(pengaturan, input.tahun);
  const bpjsKaryawan = hitungBpjsKaryawan(upahBpjs, tabel);
  const bpjsPerusahaan = hitungBpjsPerusahaan(upahBpjs, tabel);

  // Attendance cuts (E2): daily rate from the full monthly figure. Sick days
  // deduct the same daily rate (unpaid sick); probation adds configured fines.
  const tarifHarian = hariKerja > 0 ? gajiSebulan / hariKerja : 0;
  const potonganAlpa = rupiah(Math.max(0, input.alpaHari) * tarifHarian);
  const potonganSakit = rupiah(Math.max(0, input.sakitHari) * tarifHarian);
  const probation = input.statusKaryawan === 'probation' && pengaturan.dendaProbation.aktif;
  const dendaTelat = probation ? rupiah(input.telatKali) * pengaturan.dendaProbation.telatPerKejadian : 0;
  const dendaAlpa = probation ? rupiah(input.alpaHari) * pengaturan.dendaProbation.alpaPerHari : 0;

  const total =
    pokok +
    tunjanganJabatan +
    transportMakan +
    tunjanganKehadiran +
    lembur +
    thr +
    rapel +
    tunjanganPajak +
    klaim -
    bpjsKaryawan.total -
    potonganAlpa -
    potonganSakit -
    dendaTelat -
    dendaAlpa;

  return {
    pokok,
    tunjanganJabatan,
    transportMakan,
    tunjanganKehadiran,
    lembur,
    thr,
    rapel,
    tunjanganPajak,
    klaim,
    brutoPajak,
    upahBpjs,
    pphTer,
    bpjsKaryawan,
    bpjsPerusahaan,
    potonganAlpa,
    potonganSakit,
    dendaTelat,
    dendaAlpa,
    thp: bulatkan(total, pengaturan.pembulatan),
    adalahDesember: adalahBulanDesember(input.bulan),
    faktorProrata,
  };
}
