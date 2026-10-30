// Monthly PPh 21 under the TER scheme (D1). Pure: the caller supplies the
// bracket rows from PengaturanPayroll, never a hardcoded rate.

import type { BarisTer } from '../payroll-store/pengaturan';

export type KategoriTer = 'A' | 'B' | 'C';

// Rate for one monthly gross: first row whose ceiling covers the gross wins;
// above every ceiling the top row applies.
export function tarifTer(brutoBulanan: number, kategori: KategoriTer, baris: BarisTer[]): number {
  const urut = [...baris]
    .filter((b) => b.kategori === kategori)
    .sort((a, b) => a.penghasilanSampai - b.penghasilanSampai);
  const teratas = urut[urut.length - 1];
  if (!teratas) return 0;
  const kena = urut.find((b) => brutoBulanan <= b.penghasilanSampai);
  return (kena ?? teratas).tarifPersen;
}

// Employer-borne PPh under the net method (A2): computed on the gross
// before the tax allowance, then returned to gross it up.
export function hitungPphTer(brutoBulanan: number, kategori: KategoriTer, baris: BarisTer[]): number {
  const dasar = Math.max(0, brutoBulanan);
  return Math.round((dasar * tarifTer(dasar, kategori, baris)) / 100);
}

// December uses the same monthly TER until year-to-date income is tracked;
// the annual reconciliation lands at run level (Task 6).
export function adalahBulanDesember(bulan: string): boolean {
  return bulan.endsWith('-12');
}
