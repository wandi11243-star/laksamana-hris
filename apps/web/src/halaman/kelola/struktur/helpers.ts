// Helper functions and pure mappings for salary structure editor.

import type { BarisTunjangan, StrukturKaryawan } from '@/lib/payroll-api';
import type { JenisHariDibayar, KomponenGajiAtur } from '@/lib/payroll/pengaturan';
import type { BarisKatalogForm, FormStrukturData, KaryawanProfilRingkas } from './types';

export const rp = (n: number): string => `Rp${Math.round(n).toLocaleString('id-ID')}`;

export function labelStatusKerja(status?: string | null): string {
  const s = (status ?? '').toUpperCase();
  if (s === 'PROBATION') return 'Training (probation)';
  if (s === 'TETAP') return 'Tetap';
  return status || 'Belum diisi';
}

/** A row that only holds bank or PTKP (no pay yet) still counts as unfilled. */
export function gajiTerisi(s?: StrukturKaryawan): boolean {
  return s !== undefined && (s.struktur.pokok > 0 || s.tunjangan.some((t) => t.nominal > 0 || (t.tarifHarian ?? 0) > 0));
}

export function aturanCutiDari(dibayarSaat?: JenisHariDibayar[]): string {
  if (!dibayarSaat || dibayarSaat.length === 0) {
    return 'Hanya saat hadir';
  }
  const adaCuti = dibayarSaat.includes('cuti');
  const adaPh = dibayarSaat.includes('ph');
  const adaIzin = dibayarSaat.includes('izin_dibayar');

  if (adaCuti && adaPh && adaIzin) {
    return 'Tetap dibayar saat cuti, libur nasional, dan izin berbayar';
  }
  const daftar: string[] = [];
  if (adaCuti) daftar.push('cuti');
  if (adaPh) daftar.push('PH');
  if (adaIzin) daftar.push('izin dibayar');
  return `Dibayar saat ${daftar.join(', ')}`;
}

export function kelompokLegacy(nama: string): 'jabatan' | 'transport' | 'kehadiran' | 'makan' | null {
  const n = (nama || '').toLowerCase();
  if (n.includes('jabat')) {
    return 'jabatan';
  }
  if (n.includes('makan') || n.includes('meal') || n.includes('konsumsi')) {
    return 'makan';
  }
  if (n.includes('hadir')) {
    return 'kehadiran';
  }
  if (
    n.includes('transport') ||
    n.includes('bbm') ||
    n.includes('bensin') ||
    n.includes('parkir') ||
    n.includes('dinas')
  ) {
    return 'transport';
  }
  return null;
}

export function inisialisasiForm(
  struktur: StrukturKaryawan | null | undefined,
  katalog: KomponenGajiAtur[],
  bankUtama: string,
  karyawan?: KaryawanProfilRingkas | null,
): FormStrukturData {
  const tunjanganLama = struktur?.tunjangan ?? [];

  // Extract meal allowance personal daily rate if configured
  const barisMakan = tunjanganLama.find((t) => t.kode === 'makan');
  const tarifMakan = barisMakan?.tarifHarian !== undefined ? barisMakan.tarifHarian : null;

  // Build form allowance list:
  // 1. Active catalog items (or existing matches)
  // 2. Legacy rows matching catalog groups (jabatan, transport, kehadiran) without duplicate empty slots
  // 3. Other legacy rows without code (excluding 0-nominal meal rows, and warning on positive meal rows)
  const tunjanganForm: BarisKatalogForm[] = [];
  const kodeDitangani = new Set<string>();
  const legacyDitangani = new Set<BarisTunjangan>();

  const KODE_KATALOG_LEGACY = new Set(['jabatan', 'transport', 'kehadiran']);

  for (const kat of katalog) {
    const kode = kat.kode.toLowerCase();
    kodeDitangani.add(kode);

    const cocok = tunjanganLama.find((t) => t.kode && t.kode.toLowerCase() === kode);

    if (cocok) {
      tunjanganForm.push({
        kode: kat.kode,
        nama: kat.nama || cocok.nama,
        nominal: cocok.nominal,
        kenaPajak: cocok.kenaPajak,
        kenaBpjs: cocok.kenaBpjs,
        nonaktif: !kat.aktif,
        baru: false,
        aturanCuti: aturanCutiDari(kat.dibayarSaat),
      });
    } else if (KODE_KATALOG_LEGACY.has(kode)) {
      const legacyMatches = tunjanganLama.filter(
        (t) => !t.kode && kelompokLegacy(t.nama) === kode,
      );
      if (legacyMatches.length > 0) {
        // Show legacy matching rows instead of the empty catalog slot, without code
        for (const t of legacyMatches) {
          tunjanganForm.push({
            kode: undefined,
            nama: t.nama,
            nominal: t.nominal,
            kenaPajak: t.kenaPajak,
            kenaBpjs: t.kenaBpjs,
            nonaktif: false,
            baru: false,
            aturanCuti: aturanCutiDari(kat.dibayarSaat),
          });
          legacyDitangani.add(t);
        }
      } else if (kat.aktif) {
        tunjanganForm.push({
          kode: kat.kode,
          nama: kat.nama,
          nominal: 0,
          kenaPajak: true,
          kenaBpjs: true,
          nonaktif: false,
          baru: true,
          aturanCuti: aturanCutiDari(kat.dibayarSaat),
        });
      }
    } else if (kat.aktif) {
      tunjanganForm.push({
        kode: kat.kode,
        nama: kat.nama,
        nominal: 0,
        kenaPajak: true,
        kenaBpjs: true,
        nonaktif: false,
        baru: true,
        aturanCuti: aturanCutiDari(kat.dibayarSaat),
      });
    }
  }

  // Preserve legacy rows without code or custom rows not in catalog
  for (const t of tunjanganLama) {
    if (t.kode === 'makan') continue;
    if (legacyDitangani.has(t)) continue;

    const kode = t.kode ? t.kode.toLowerCase() : '';
    if (!kode || !kodeDitangani.has(kode)) {
      if (!t.kode && kelompokLegacy(t.nama) === 'makan') {
        if (t.nominal <= 0) {
          // Hide 0-value legacy meal row from form; will be sent back on save if rate not set
          continue;
        }
        // Legacy meal row with positive amount: display with warning notice
        tunjanganForm.push({
          kode: undefined,
          nama: t.nama,
          nominal: t.nominal,
          kenaPajak: t.kenaPajak,
          kenaBpjs: t.kenaBpjs,
          nonaktif: false,
          baru: false,
          aturanCuti: 'Tetap dibayar saat cuti, libur nasional, dan izin berbayar',
          catatan: 'Tidak ikut dibayar selama belum memakai komponen katalog. Pindahkan ke komponen yang sesuai.',
        });
        continue;
      }

      tunjanganForm.push({
        kode: t.kode,
        nama: t.nama,
        nominal: t.nominal,
        kenaPajak: t.kenaPajak,
        kenaBpjs: t.kenaBpjs,
        nonaktif: false,
        baru: false,
        aturanCuti: 'Tetap dibayar saat cuti, libur nasional, dan izin berbayar',
      });
    }
  }

  // Resolve probation vs tetap status
  const statusKerja = (karyawan?.status_kerja ?? '').toUpperCase();
  const status: 'probation' | 'tetap' =
    statusKerja !== ''
      ? statusKerja === 'PROBATION'
        ? 'probation'
        : 'tetap'
      : struktur?.probation
        ? 'probation'
        : 'tetap';

  return {
    pokok: Math.max(0, struktur?.struktur.pokok ?? 0),
    tunjangan: tunjanganForm,
    tarifMakan,
    bank: struktur?.bank || bankUtama || 'BCA',
    rekening: struktur?.rekening || '',
    npwp: struktur?.npwp || '',
    ptkp: struktur?.ptkp || 'TK/0',
    status,
  };
}

export function susunTunjanganSimpan(
  tunjanganForm: BarisKatalogForm[],
  tarifMakan: number | null,
  tunjanganAwal: BarisTunjangan[],
): BarisTunjangan[] {
  const hasil: BarisTunjangan[] = [];

  for (const baris of tunjanganForm) {
    // New catalog components with 0 value were never filled, omit them
    if (baris.baru && baris.nominal <= 0) {
      continue;
    }
    const item: BarisTunjangan = {
      nama: baris.nama,
      nominal: Math.max(0, baris.nominal),
      kenaPajak: baris.kenaPajak,
      kenaBpjs: baris.kenaBpjs,
    };
    if (baris.kode) {
      item.kode = baris.kode;
    }
    hasil.push(item);
  }

  // Find initial meal allowance row to inherit tax and BPJS flags
  const barisMakanKode = tunjanganAwal.find((t) => t.kode === 'makan');
  const barisMakanLegacyNolList = tunjanganAwal.filter(
    (t) => !t.kode && kelompokLegacy(t.nama) === 'makan' && t.nominal === 0,
  );
  const barisMakanAwal =
    barisMakanKode ??
    tunjanganAwal.find((t) => (!t.kode && kelompokLegacy(t.nama) === 'makan') || t.kode === 'makan');

  const kenaPajakMakan = barisMakanAwal ? barisMakanAwal.kenaPajak : false;
  const kenaBpjsMakan = barisMakanAwal ? barisMakanAwal.kenaBpjs : false;

  if (tarifMakan !== null) {
    // HR filled a daily rate (0 or positive): save coded 'makan' row
    hasil.push({
      kode: 'makan',
      nama: 'Uang makan',
      nominal: 0,
      tarifHarian: Math.max(0, tarifMakan),
      kenaPajak: kenaPajakMakan,
      kenaBpjs: kenaBpjsMakan,
    });
  } else if (barisMakanLegacyNolList.length > 0) {
    // HR did not fill daily rate; restore 0-value legacy meal row intact
    for (const b of barisMakanLegacyNolList) {
      hasil.push({
        nama: b.nama,
        nominal: b.nominal,
        kenaPajak: b.kenaPajak,
        kenaBpjs: b.kenaBpjs,
      });
    }
  } else if (barisMakanKode) {
    // Explicitly reset meal allowance rate to division default
    hasil.push({
      kode: 'makan',
      nama: barisMakanKode.nama || 'Uang makan',
      nominal: 0,
      tarifHarian: null,
      kenaPajak: kenaPajakMakan,
      kenaBpjs: kenaBpjsMakan,
    });
  }

  return hasil;
}

export function cekFormDirty(awal: FormStrukturData, sekarang: FormStrukturData): boolean {
  if (awal.pokok !== sekarang.pokok) return true;
  if (awal.tarifMakan !== sekarang.tarifMakan) return true;
  if (awal.bank !== sekarang.bank) return true;
  if (awal.rekening !== sekarang.rekening) return true;
  if (awal.npwp !== sekarang.npwp) return true;
  if (awal.ptkp !== sekarang.ptkp) return true;
  if (awal.status !== sekarang.status) return true;

  if (awal.tunjangan.length !== sekarang.tunjangan.length) return true;
  for (let i = 0; i < awal.tunjangan.length; i++) {
    const a = awal.tunjangan[i]!;
    const s = sekarang.tunjangan[i]!;
    if (a.nominal !== s.nominal) return true;
    if (a.kenaPajak !== s.kenaPajak) return true;
    if (a.kenaBpjs !== s.kenaBpjs) return true;
  }

  return false;
}

export function hitungTotalPenawaran(
  pokok: number,
  tunjangan: BarisKatalogForm[],
  tarifMakan: number | null,
  hariKerjaSebulan: number,
): { total: number; totalPokok: number; totalTunjangan: number; perkiraanMakan: number } {
  const totalPokok = Math.max(0, pokok);
  const totalTunjangan = tunjangan.reduce((acc, t) => acc + Math.max(0, t.nominal), 0);
  const perkiraanMakan = tarifMakan && tarifMakan > 0 ? tarifMakan * Math.max(1, hariKerjaSebulan) : 0;
  const total = totalPokok + totalTunjangan + perkiraanMakan;

  return { total, totalPokok, totalTunjangan, perkiraanMakan };
}
