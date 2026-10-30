// Versioned payroll table lookup. Every rate lives in PengaturanPayroll
// (Task 0); this module only selects the row set for a given year.

import type { PengaturanPayroll, TabelBpjsTahun, TabelTerTahun } from '../payroll-store/pengaturan';

// Newest table at or before the requested year; when the year predates all
// stored tables, the earliest table applies so old runs stay reproducible.
function pilihTahun<T extends { tahun: number }>(semua: T[], tahun: number): T {
  const temu = [...semua].sort((a, b) => a.tahun - b.tahun);
  let pilih: T | undefined;
  for (const t of temu) {
    if (t.tahun <= tahun) pilih = t;
  }
  const hasil = pilih ?? temu[0];
  if (!hasil) throw new Error('Tabel payroll belum diatur.');
  return hasil;
}

// Monthly TER brackets for the year (D1).
export function tabelTer(pengaturan: PengaturanPayroll, tahun: number): TabelTerTahun {
  return pilihTahun(pengaturan.terPerTahun, tahun);
}

// BPJS rates + wage caps for the year (D2).
export function tabelBpjs(pengaturan: PengaturanPayroll, tahun: number): TabelBpjsTahun {
  return pilihTahun(pengaturan.bpjsPerTahun, tahun);
}
