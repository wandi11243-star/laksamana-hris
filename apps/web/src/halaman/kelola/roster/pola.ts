import type { SelRoster } from '../roster-batch';

export interface ItemPola {
  u: string;
  d: string;
  nilai: SelRoster;
}

export function buatPola(
  kru: string[], hari: string[], kerja: number, libur: number, shiftKerja: string,
  shiftLibur: string, mulai: string, posisi = 0,
): ItemPola[] {
  if (!Number.isInteger(kerja) || !Number.isInteger(libur) || kerja < 1 || libur < 1 || shiftKerja === '' || shiftLibur === '') return [];
  const awal = hari.indexOf(mulai);
  if (awal < 0) return [];
  const siklus = kerja + libur;
  const posisiSiklus = ((Math.trunc(posisi) % siklus) + siklus) % siklus;
  return kru.flatMap((u) => hari.slice(awal).map((d, i) => ({
    u, d, nilai: { t: ((i + posisiSiklus) % siklus) < kerja ? shiftKerja : shiftLibur, m: '', s: '', n: '' },
  })));
}
