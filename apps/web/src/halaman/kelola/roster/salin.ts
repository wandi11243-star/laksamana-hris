import type { SelRoster } from '../roster-batch';
import { isSelCutiTerlindungi } from './kode-terkunci';

export interface SelSumber { u: string; d: string; nilai: SelRoster }
export interface SelTarget { u: string; d: string; nilai?: SelRoster }
export interface OpsiSalin { timpa: boolean; hariKerja: boolean }
export interface RencanaSalin { isi: Array<{ u: string; d: string; nilai: SelRoster }>; timpa: number; cuti: number }

const tanggal = (s: string) => new Date(`${s}T12:00:00Z`);

export function tanggalSumber(target: string, bulanSumber: string, samakanHari: boolean): string {
  if (!samakanHari) {
    const [year, month] = bulanSumber.split('-').map(Number);
    const day = Number(target.slice(8));
    const maxDay = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
    return day <= maxDay ? `${bulanSumber}-${target.slice(8)}` : '';
  }
  for (const jarak of [28, 35]) {
    const kandidat = tanggal(target);
    kandidat.setUTCDate(kandidat.getUTCDate() - jarak);
    const hasil = kandidat.toISOString().slice(0, 10);
    if (hasil.startsWith(`${bulanSumber}-`)) return hasil;
  }
  return `${bulanSumber}-${target.slice(8)}`;
}

export function rencanaSalin(sumber: SelSumber[], target: SelTarget[], bulanSumber: string, opsi: OpsiSalin): RencanaSalin {
  const asal = new Map(sumber.map((s) => [`${s.u}|${s.d}`, s.nilai]));
  const isi: RencanaSalin['isi'] = [];
  let timpa = 0; let cuti = 0;
  for (const t of target) {
    // Leave cells stay put and leave codes never stamp onto new cells: both
    // land in the skipped count for the preview dialog.
    if (t.nilai && isSelCutiTerlindungi(t.nilai)) { cuti += 1; continue; }
    if (t.nilai && !opsi.timpa) continue;
    const dAsal = tanggalSumber(t.d, bulanSumber, opsi.hariKerja);
    const nilai = asal.get(`${t.u}|${dAsal}`);
    if (!nilai) continue;
    if (isSelCutiTerlindungi(nilai)) { cuti += 1; continue; }
    if (t.nilai) timpa += 1;
    isi.push({ u: t.u, d: t.d, nilai: { ...nilai } });
  }
  return { isi, timpa, cuti };
}
