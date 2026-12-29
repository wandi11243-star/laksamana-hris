import { klien } from './api';
import { unduhTerlindungi } from './unduh';

export interface UpahHarianLunas {
  at: number;
  oleh: string;
}

export interface KetukanShift {
  id: string;
  jam: string;
  status: string;
  foto_url: string | null;
}

export interface ShiftRincian {
  id: string;
  tgl: string;
  m: string;
  s: string;
  divisi: string;
  posisi: string;
  jam: number;
  tarif: number;
  tambahan: number;
  upah: number;
  hadir: string;
  dibayar: boolean;
  /** Who requested the shift. Empty on older servers. */
  diminta_oleh?: string;
  /** Minutes clocked in after the shift start. */
  telat_menit?: number;
  /** Minutes between clock-in and clock-out, null until both exist. */
  kerja_menit?: number | null;
  masuk?: KetukanShift | null;
  pulang?: KetukanShift | null;
  /** Who approved the wage for the DW to see; null = not yet. Missing on older servers. */
  upah_setuju?: UpahHarianLunas | null;
  /** The DW sees the amount (approved, week paid, or before approval existed). */
  upah_terlihat?: boolean;
}

export interface WorkerUpah {
  dw_id: string;
  nama: string;
  shift: number;
  jam: number;
  total: number;
  alfa: number;
  belum: number;
  rincian: ShiftRincian[];
}

export interface TujuanTransfer {
  kunci: string;
  jenis: string;
  bank: string;
  nomor: string;
  atas_nama: string;
  lengkap: boolean;
  total: number;
  shift: number;
  lunas: UpahHarianLunas | null;
  orang: WorkerUpah[];
}

export interface RingkasanUpahHarian {
  orang: number;
  transfer: number;
  shift: number;
  total: number;
  sudah_transfer: number;
  sisa: number;
  alfa: number;
  belum_dikonfirmasi: number;
}

export interface UpahHarianData {
  senin: string;
  sampai: string;
  boleh_tandai: boolean;
  jam_dasar: number;
  tambahan_panjang: number;
  tarif_kosong: string[];
  ringkasan: RingkasanUpahHarian;
  tujuan: TujuanTransfer[];
}

export interface TandaiHasil {
  kunci: string;
  nyala: boolean;
  lunas: UpahHarianLunas | null;
}

export const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Parse YYYY-MM-DD into [year, month, day] numbers. Throws on invalid input. */
export function parseYMD(iso: string): [number, number, number] {
  const parts = iso.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (
    parts.length !== 3 ||
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d)
  ) {
    throw new Error(`Format tanggal tidak valid: ${iso}`);
  }
  return [y, m, d];
}

/** Monday of that date in Asia/Jakarta calendar date. */
export function seninDari(dateISO: string | Date): string {
  let date: Date;
  if (typeof dateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
    const [y, m, d] = parseYMD(dateISO);
    date = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));
  } else {
    date = typeof dateISO === 'string' ? new Date(dateISO) : dateISO;
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  const weekdayMap: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const weekday = parts.weekday ?? '';
  const diff = weekdayMap[weekday] ?? 0;

  const yPart = parts.year ?? '';
  const mPart = parts.month ?? '';
  const dPart = parts.day ?? '';
  const [y, m, d] = parseYMD(`${yPart}-${mPart}-${dPart}`);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  utcDate.setUTCDate(utcDate.getUTCDate() - diff);

  const resY = utcDate.getUTCFullYear();
  const resM = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const resD = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${resY}-${resM}-${resD}`;
}

/** Shift Monday date by n weeks. */
export function geserMinggu(senin: string, n: number): string {
  const [y, m, d] = parseYMD(senin);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + n * 7);
  const resY = date.getUTCFullYear();
  const resM = String(date.getUTCMonth() + 1).padStart(2, '0');
  const resD = String(date.getUTCDate()).padStart(2, '0');
  return `${resY}-${resM}-${resD}`;
}

/** Format Monday date as "9–15 Nov 2026" or "26 Okt – 1 Nov 2026". */
export function labelMinggu(senin: string): string {
  const [y1, m1, d1] = parseYMD(senin);
  const tglAkhir = new Date(Date.UTC(y1, m1 - 1, d1));
  tglAkhir.setUTCDate(tglAkhir.getUTCDate() + 6);

  const y2 = tglAkhir.getUTCFullYear();
  const m2 = tglAkhir.getUTCMonth();
  const d2 = tglAkhir.getUTCDate();

  const b1 = BULAN[m1 - 1] ?? '';
  const b2 = BULAN[m2] ?? '';

  if (y1 === y2 && m1 - 1 === m2) {
    return `${d1}\u2013${d2} ${b1} ${y1}`;
  }
  if (y1 === y2) {
    return `${d1} ${b1} \u2013 ${d2} ${b2} ${y1}`;
  }
  return `${d1} ${b1} ${y1} \u2013 ${d2} ${b2} ${y2}`;
}

export async function bacaUpahHarian(senin: string): Promise<UpahHarianData> {
  return klien.get<UpahHarianData>(`/hris/upah-harian/${encodeURIComponent(senin)}`);
}

export interface MetaUpahHarian {
  /** Destinations matching the current filter. */
  total: number;
  semua: number;
  per_jenis: Record<string, number>;
}

/** The week with one page of destinations; the summary still covers all of them. */
export async function bacaUpahHarianHalaman(senin: string, saring: { jenis: string; halaman: number; per: number }): Promise<{ data: UpahHarianData; meta: MetaUpahHarian }> {
  const p = new URLSearchParams({ page: String(saring.halaman), per_page: String(saring.per) });
  if (saring.jenis !== '') p.set('jenis', saring.jenis);
  return klien.halaman<UpahHarianData, MetaUpahHarian>(`/hris/upah-harian/${encodeURIComponent(senin)}?${p.toString()}`);
}

export async function tandaiUpahHarian(senin: string, kunci: string, nyala: boolean): Promise<TandaiHasil> {
  return klien.post<TandaiHasil>(`/hris/upah-harian/${encodeURIComponent(senin)}/tandai`, { kunci, nyala });
}

export interface SetujuiHasil {
  nyala: boolean;
  setuju: Record<string, UpahHarianLunas | null>;
}

/** Approve (nyala) or withdraw the wage of shifts so the DW can see the amount. */
export async function setujuiUpahHarian(senin: string, ajuanIds: string[], nyala: boolean): Promise<SetujuiHasil> {
  return klien.post<SetujuiHasil>(`/hris/upah-harian/${encodeURIComponent(senin)}/setujui`, { ajuan_ids: ajuanIds, nyala });
}

export async function unduhUpahHarian(senin: string): Promise<void> {
  return unduhTerlindungi(`/hris/upah-harian/${encodeURIComponent(senin)}/export`, `upah-harian-${senin}.csv`);
}
