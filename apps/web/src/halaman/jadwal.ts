import type { JadwalSayaItem } from '@laksamana/api';

// Date maths for the crew schedule screen. Dates travel as plain
// YYYY-MM-DD strings; parsing happens at local noon so a DST or timezone
// shift can never move a calendar day.

const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function dua(n: number): string {
  return String(n).padStart(2, '0');
}

export function tanggalDari(d: Date): string {
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
}

export function tanggalKini(): string {
  return tanggalDari(new Date());
}

export function pecahTanggal(tgl: string): Date {
  const [tahun = 0, bulan = 1, hari = 1] = tgl.split('-').map(Number);
  return new Date(tahun, bulan - 1, hari, 12);
}

export function geserHari(tgl: string, hari: number): string {
  const d = pecahTanggal(tgl);
  d.setDate(d.getDate() + hari);
  return tanggalDari(d);
}

// Monday-first week, matching the Indonesian work week: Sunday belongs to
// the week that started six days earlier.
export function awalMinggu(tgl: string): string {
  const d = pecahTanggal(tgl);
  return geserHari(tgl, -((d.getDay() + 6) % 7));
}

/** Monday-first column index (0 = Monday) for a date. */
export function offsetMinggu(tgl: string): number {
  return (pecahTanggal(tgl).getDay() + 6) % 7;
}

export function mingguDari(tgl: string): string[] {
  const awal = awalMinggu(tgl);
  return Array.from({ length: 7 }, (_, i) => geserHari(awal, i));
}

export function bulanDari(tgl: string): string {
  return tgl.slice(0, 7);
}

export function hariBulan(bulan: string): string[] {
  const [tahun = 0, bln = 1] = bulan.split('-').map(Number);
  // Day 0 of the next month is the last day of this one.
  const jumlah = new Date(tahun, bln, 0).getDate();
  return Array.from({ length: jumlah }, (_, i) => `${bulan}-${dua(i + 1)}`);
}

export function geserBulan(bulan: string, langkah: number): string {
  const [tahun = 0, bln = 1] = bulan.split('-').map(Number);
  const d = new Date(tahun, bln - 1 + langkah, 1, 12);
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}`;
}

interface BagianTanggal {
  hari: string;
  hariPanjang: string;
  tanggal: number;
  bulan: string;
  bulanPanjang: string;
  tahun: number;
}

function bacaTanggal(tgl: string): BagianTanggal {
  const d = pecahTanggal(tgl);
  return {
    hari: HARI_PENDEK[d.getDay()] ?? '',
    hariPanjang: HARI_PANJANG[d.getDay()] ?? '',
    tanggal: d.getDate(),
    bulan: BULAN_PENDEK[d.getMonth()] ?? '',
    bulanPanjang: BULAN_PANJANG[d.getMonth()] ?? '',
    tahun: d.getFullYear(),
  };
}

/** "Sen, 20 Okt" for a date row. */
export function formatHari(tgl: string): string {
  const t = bacaTanggal(tgl);
  return `${t.hari}, ${t.tanggal} ${t.bulan}`;
}

/** "Senin, 20 Oktober 2026" for an accessible name. */
export function formatTanggal(tgl: string): string {
  const t = bacaTanggal(tgl);
  return `${t.hariPanjang}, ${t.tanggal} ${t.bulanPanjang} ${t.tahun}`;
}

/** "20–26 Okt 2026", collapsing the parts both ends share. */
export function labelRentang(dari: string, sampai: string): string {
  const a = bacaTanggal(dari);
  const b = bacaTanggal(sampai);
  if (dari === sampai) return `${a.tanggal} ${a.bulan} ${a.tahun}`;
  if (a.tahun === b.tahun && a.bulan === b.bulan) {
    return `${a.tanggal}–${b.tanggal} ${a.bulan} ${a.tahun}`;
  }
  if (a.tahun === b.tahun) {
    return `${a.tanggal} ${a.bulan} – ${b.tanggal} ${b.bulan} ${a.tahun}`;
  }
  return `${a.tanggal} ${a.bulan} ${a.tahun} – ${b.tanggal} ${b.bulan} ${b.tahun}`;
}

/** "Oktober 2026" for the month pager. */
export function labelBulan(bulan: string): string {
  const [tahun = '', bln = ''] = bulan.split('-');
  const nama = BULAN_PANJANG[Number(bln) - 1] ?? bln;
  return `${nama} ${tahun}`;
}

/**
 * One-line shift label: plain shifts use the cell hours, block shifts list
 * every block because the crew leaves in between (J4).
 */
export function ringkasShift(item: JadwalSayaItem): string {
  const berblok = (item.blok?.length ?? 0) >= 2;
  const jam = berblok
    ? (item.blok ?? []).map((b) => `${b.mulai}–${b.selesai}`).join(', ')
    : `${item.mulai}–${item.selesai}`;
  return `${item.nama} ${jam}`;
}
