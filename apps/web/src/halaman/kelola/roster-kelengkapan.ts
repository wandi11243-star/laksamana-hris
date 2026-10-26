import type { RosterRingkasanDivisi } from '@laksamana/api';

export function bulanSasaran(tanggal: string, hariMulai: number): string {
  const [tahun, bulan] = tanggal.slice(0, 7).split('-').map(Number);
  const tanggalSasaran = new Date(Date.UTC(tahun ?? 2000, (bulan ?? 1) - 1 + (Number(tanggal.slice(8, 10)) >= hariMulai ? 1 : 0), 1));
  return `${tanggalSasaran.getUTCFullYear()}-${String(tanggalSasaran.getUTCMonth() + 1).padStart(2, '0')}`;
}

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
