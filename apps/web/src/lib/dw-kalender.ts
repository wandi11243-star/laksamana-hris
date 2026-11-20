import { geserHariWib } from './dw';

const hariAwalBulan = (bulan: string) => `${bulan}-01`;

export function rentangBulanWib(bulan: string): { dari: string; sampai: string } {
  const [tahun, nomor] = bulan.split('-').map(Number);
  const hariAkhir = new Date(Date.UTC(tahun ?? 0, nomor ?? 1, 0)).toISOString().slice(0, 10);
  return { dari: hariAwalBulan(bulan), sampai: hariAkhir };
}

export function tanggalKalenderBulan(bulan: string): string[] {
  const awal = hariAwalBulan(bulan);
  const hari = new Date(`${awal}T00:00:00Z`).getUTCDay();
  const mundurKeSenin = hari === 0 ? 6 : hari - 1;
  const mulai = geserHariWib(awal, -mundurKeSenin);
  return Array.from({ length: 42 }, (_, i) => geserHariWib(mulai, i));
}

export function geserBulanWib(tgl: string, jumlah: number): string {
  const [tahun, bulan, tanggal] = tgl.split('-').map(Number);
  const tujuan = new Date(Date.UTC(tahun ?? 0, (bulan ?? 1) - 1 + jumlah, 1));
  const akhir = new Date(Date.UTC(tujuan.getUTCFullYear(), tujuan.getUTCMonth() + 1, 0)).getUTCDate();
  tujuan.setUTCDate(Math.min(tanggal ?? 1, akhir));
  return tujuan.toISOString().slice(0, 10);
}
