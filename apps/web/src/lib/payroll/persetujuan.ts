import type { PeranPersetujuan, PersetujuanPeran, PersetujuanRun } from '@laksamana/api';

// Pure helpers for the three-role approval panel of a payroll run.

export const URUTAN_PERAN: readonly PeranPersetujuan[] = ['hr', 'finance', 'owner'];

export const LABEL_PERAN: Record<PeranPersetujuan, string> = {
  hr: 'HR',
  finance: 'Finance',
  owner: 'Owner',
};

/** Roles that have not approved yet. */
export function peranMenunggu(p: PersetujuanRun): PeranPersetujuan[] {
  return URUTAN_PERAN.filter((r) => p[r] === null);
}

export function jumlahSetuju(p: PersetujuanRun): number {
  return URUTAN_PERAN.length - peranMenunggu(p).length;
}

/** True when approving `peran` fills the last empty slot, i.e. the server locks the run. */
export function persetujuanTerakhir(p: PersetujuanRun, peran: PeranPersetujuan): boolean {
  const sisa = peranMenunggu(p);
  return sisa.length === 1 && sisa[0] === peran;
}

/** Approval time as "14 Nov 2026 09.30 WIB". Accepts unix seconds, unix ms or ISO text. */
export function waktuWib(at: PersetujuanPeran['at']): string {
  if (at === null || at === '') return '';
  let d: Date;
  if (typeof at === 'number') d = new Date(at < 1e12 ? at * 1000 : at);
  else if (/^\d+$/.test(at)) d = new Date(Number(at) < 1e12 ? Number(at) * 1000 : Number(at));
  else d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  const bagian = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Jakarta',
  }).format(d);
  return `${bagian.replace(',', '').replace(':', '.')} WIB`;
}

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** "2026-11" to "November 2026". */
export function namaBulan(bulan: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(bulan);
  const nama = m ? NAMA_BULAN[Number(m[2]) - 1] : undefined;
  return m && nama ? `${nama} ${m[1]}` : bulan;
}
