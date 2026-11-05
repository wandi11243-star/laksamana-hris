// Pure payroll engine: salary math only, no fetch/localStorage. Every
// business number arrives via PengaturanPayroll (Task 0); standalone helpers
// below keep documented defaults only so single-argument calls stay valid,
// while hitungGaji always forwards the configured values.

import type { Pembulatan, PengaturanPayroll, TabelBpjsTahun } from './pengaturan';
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
  // Audit-only absence counts (E2): hadir already excludes these days, so
  // they never drive a second wage deduction; probation fines use them.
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
  dendaTelat: number;
  dendaAlpa: number;
  thp: number;
  adalahDesember: boolean;
  faktorProrata: number;
}

// Flat overtime pay (B1): the /173 base below is audit-only, never the payout.
// NOTE (Task 4+ callers): pass pengaturan.tarifLemburJam explicitly; the
// default only preserves single-argument calls.
// Same PTKP → TER mapping as HrisPayrollHitung::kategoriTerDariPtkp; the
// server derives the category at run time, this only drives the preview.
export function kategoriTerDariPtkp(ptkp: string): 'A' | 'B' | 'C' {
  const p = ptkp.trim().toUpperCase();
  if (['TK/2', 'TK/3', 'K/1', 'K/2', 'KI/1', 'KI/2'].includes(p)) return 'B';
  if (['K/3', 'KI/3'].includes(p)) return 'C';
  return 'A';
}

export function tarifLemburFlat(jam: number, tarifPerJam = 10000): number {
  return Math.max(0, jam) * Math.max(0, tarifPerJam);
}

// Hourly base for audit/validation only (B2).
// NOTE (Task 4+ callers): pass pengaturan.pembagiJam explicitly; the default
// only preserves single-argument calls.
export function dasarPerJam(gajiSebulan: number, pembagi = 173): number {
  if (!(pembagi > 0)) return 0;
  return Math.max(0, gajiSebulan) / pembagi;
}

// Earned leave days from accumulated overtime (B1).
// NOTE (Task 4+ callers): pass pengaturan.overtimeLeaveJam explicitly; the
// default only preserves single-argument calls.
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

// Pay period: a work date belongs to the run of its own calendar month.
export function bulanRun(tanggalISO: string): string {
  return tanggalISO.slice(0, 7);
}

function rupiah(n: number): number {
  return Math.round(Math.max(0, n));
}

const BPJS_NOL: TabelBpjsTahun = {
  tahun: 0,
  kesehatanPersenKaryawan: 0,
  kesehatanPersenPerusahaan: 0,
  batasUpahKesehatan: 0,
  jhtPersenKaryawan: 0,
  jhtPersenPerusahaan: 0,
  jpPersenKaryawan: 0,
  jpPersenPerusahaan: 0,
  batasUpahJp: 0,
  jkkPersenPerusahaan: 0,
  jkmPersenPerusahaan: 0,
};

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

  // Net method (A2): fixed-point gross-up. The tax allowance is itself
  // taxable, so re-apply TER on (gross + allowance) up to 3 passes until
  // the allowance converges.
  const brutoPajak = pokok + brutoTunjangan + lembur + thr + rapel;
  // Tax and BPJS are off unless HR turns them on; no rows means every rate is 0.
  const barisTer = pengaturan.pajakAktif ? tabelTer(pengaturan, input.tahun).baris : [];
  let tunjanganPajak = 0;
  for (let pass = 0; pass < 3; pass++) {
    const pph = hitungPphTer(brutoPajak + tunjanganPajak, input.kategoriTer, barisTer);
    if (pph === tunjanganPajak) break;
    tunjanganPajak = pph;
  }
  const pphTer = tunjanganPajak;

  // Ruling: BPJS wage = pokok + BPJS-liable allowances only; overtime, THR,
  // rapel, claims, and the tax allowance are excluded.
  const upahBpjs = pokok + upahTunjangan;
  const tabel = pengaturan.bpjsAktif ? tabelBpjs(pengaturan, input.tahun) : BPJS_NOL;
  const bpjsKaryawan = hitungBpjsKaryawan(upahBpjs, tabel);
  const bpjsPerusahaan = hitungBpjsPerusahaan(upahBpjs, tabel);

  // Attendance (E2): hadir already excludes alpa/sakit days, so the workday
  // proration above is the single wage mechanism (no per-day wage cut here).
  // Probation adds configured fines on top: per telat event, per alpa day.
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
    dendaTelat,
    dendaAlpa,
    thp: bulatkan(total, pengaturan.pembulatan),
    adalahDesember: adalahBulanDesember(input.bulan),
    faktorProrata,
  };
}
