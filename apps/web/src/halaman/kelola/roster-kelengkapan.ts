import type { RosterRingkasanDivisi } from '@laksamana/api';

export { bulanSasaran } from '../../lib/tanggal-wib';

export function dalamJendelaBeranda(tanggal: string, hariMulai: number): boolean {
  const hari = Number(tanggal.slice(8, 10));
  return hari >= hariMulai || hari <= 7;
}

export function statusKelengkapan(divisi: RosterRingkasanDivisi, tenggat: string, tanggal: string): string {
  if (divisi.selesai) return `Selesai dicek oleh ${divisi.selesai.oleh}`;
  return tanggal > tenggat ? 'Lewat tenggat' : 'Belum selesai';
}

export function urutPersenTerendah(divisi: RosterRingkasanDivisi[]): RosterRingkasanDivisi[] {
  return [...divisi].sort((a, b) => a.persen - b.persen || a.divisi.localeCompare(b.divisi, 'id'));
}
