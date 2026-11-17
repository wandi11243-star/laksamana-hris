// Single WIB day-math module for Kelola. Every "today" and day-difference
// in Kelola is anchored to Asia/Jakarta here so the Beranda banner, the
// Saldo screen and the roster lock window cannot disagree by one day near
// midnight (or on misconfigured device clocks). Date-only strings
// (YYYY-MM-DD) are compared as UTC midnights, which keeps the arithmetic
// exact without depending on the device timezone.

/** Today in WIB as YYYY-MM-DD. */
export function hariIniWib(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

/** Whole days from `dari` to `sampai` (both YYYY-MM-DD); NaN when unparseable. */
export function selisihHariWib(dari: string, sampai: string): number {
  const a = Date.parse(`${dari.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${sampai.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Last calendar day of a YYYY-MM month as YYYY-MM-DD (28-31, leap years included). Integer math only, no timezone parsing. */
export function akhirBulan(bulan: string): string {
  const tahun = Number(bulan.slice(0, 4));
  const bln = Number(bulan.slice(5, 7));
  // Day 0 of the next month is the last day of this one.
  const hari = new Date(Date.UTC(tahun, bln, 0)).getUTCDate();
  return `${bulan.slice(0, 7)}-${String(hari).padStart(2, '0')}`;
}

/** Roster target month: next month once `hariMulai` of this month is reached. */
export function bulanSasaran(tanggal: string, hariMulai: number): string {
  const [tahun, bulan] = tanggal.slice(0, 7).split('-').map(Number);
  const sasaran = new Date(Date.UTC(tahun ?? 2000, (bulan ?? 1) - 1 + (Number(tanggal.slice(8, 10)) >= hariMulai ? 1 : 0), 1));
  return `${sasaran.getUTCFullYear()}-${String(sasaran.getUTCMonth() + 1).padStart(2, '0')}`;
}

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** 2026-10-22 as "22 Oktober 2026"; anything else comes back unchanged. */
export function labelTanggalPanjang(tanggal: string): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(tanggal);
  const nama = cocok ? NAMA_BULAN[Number(cocok[2]) - 1] : undefined;
  return cocok && nama ? `${Number(cocok[3])} ${nama} ${cocok[1]}` : tanggal;
}

/** The day a salary change starts paying: its date, or the 1st; a mid-month date waits for next month when pay changes by month. */
export function mulaiBerlakuPerubahan(
  berlakuBulan: string,
  berlakuTanggal: string | null,
  mode: 'prorata' | 'bulan_berikutnya',
): string {
  if (berlakuTanggal === null || berlakuTanggal === '') return `${berlakuBulan}-01`;
  if (mode === 'prorata' || berlakuTanggal.slice(8, 10) === '01') return berlakuTanggal;
  return `${bulanSasaran(`${berlakuBulan}-28`, 1)}-01`;
}
