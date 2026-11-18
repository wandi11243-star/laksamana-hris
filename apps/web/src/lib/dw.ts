import type { DwAjuan, DwBentrok, DwJadwalRow, DwOverview, DwPekerja, DwPekerjaBody, DwPeran, DwPermintaan, DwSetting } from '@laksamana/api';
import { ApiError, klien } from './api';
import { useQueryAman } from './query-aman';
import { hariIniWib, labelTanggalPanjang } from './tanggal-wib';

// Pekerja Harian (DW) in Kelola. The data stays in the DW module of
// laksamana-api; HRIS only reads and writes it through /dw/*. Access is
// decided by the server: GET /dw/overview answers 403 to anyone without the
// `dw` module, and its `peran` says what the caller may see and change.

export const KUNCI_DW = ['kelola-dw'];

/** Divisions the DW module ships with (deploy/dw DIVISI); setting.posisiDivisi may add more. */
export const DIVISI_DW_BAWAAN = ['bar', 'kitchen', 'floor', 'cashier'];

export function geserHariWib(tgl: string, n: number): string {
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * null = the caller has no DW access (403): DW parts stay hidden, no error.
 * One bootstrap shared by every DW screen: a week back (attendance catch-up)
 * to two months ahead, plus every request/assignment still MENUNGGU.
 */
export function useDw(aktif = true) {
  const hari = hariIniWib();
  return useQueryAman<DwOverview | null>(
    KUNCI_DW,
    async () => {
      try {
        const data = await klien.get<DwOverview>(`/dw/overview?from=${geserHariWib(hari, -7)}&to=${geserHariWib(hari, 60)}`);
        if (!Array.isArray(data?.pekerja)) return null;
        return { ...data, ajuan: data.ajuan ?? [], permintaan: data.permintaan ?? [] };
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
    { enabled: aktif, staleTime: 60_000 },
  );
}

/** Only HRD sees bank/rekening and may add, change or delete DW. Heads never see money. */
export function hrdDw(peran: DwPeran | undefined): boolean {
  return peran?.hrd === 1;
}

/** CSV column to list: trimmed, empties dropped. */
export function daftarCsv(v: string | null | undefined): string[] {
  return (v ?? '').split(',').map((x) => x.trim()).filter((x) => x !== '');
}

/** "bar" -> "Bar". */
export function labelDivisiDw(kunci: string): string {
  return kunci === '' ? '' : kunci.charAt(0).toUpperCase() + kunci.slice(1);
}

export function pilihanDivisiDw(setting: DwOverview['setting']): string[] {
  const dariSetting = Object.keys(setting?.posisiDivisi ?? {});
  return [...new Set([...DIVISI_DW_BAWAAN, ...dariSetting])];
}

const POSISI_BAWAAN: Record<string, string[]> = {
  bar: ['Bar Helper', 'Dishwasher'],
  kitchen: ['Kitchen Helper', 'Dishwasher'],
  floor: ['Waiter/Waitress', 'Host', 'Cleaning'],
  cashier: ['Cashier'],
};

/** Positions offered for the chosen divisions, as the DW panel does (setting first, defaults second). */
export function pilihanPosisiDw(setting: DwOverview['setting'], divisi: string[]): string[] {
  const peta = setting?.posisiDivisi ?? {};
  const semua = divisi.flatMap((d) => (Array.isArray(peta[d]) ? peta[d] : (POSISI_BAWAAN[d] ?? [])));
  return [...new Set(semua)];
}

export type LingkupDw = 'aktif' | 'keluar' | 'semua';

/** Same filters as the Karyawan list: Aktif/Sudah keluar map to AKTIF/NONAKTIF; division by kode or nama. */
export function saringDw(
  pekerja: DwPekerja[],
  f: { lingkup: LingkupDw; divisi?: { kode: string; nama: string } | null; q: string },
): DwPekerja[] {
  const q = f.q.trim().toLowerCase();
  const kunci = f.divisi ? [f.divisi.kode.toLowerCase(), f.divisi.nama.toLowerCase()] : null;
  return pekerja.filter((p) => {
    if (f.lingkup === 'aktif' && p.status !== 'AKTIF') return false;
    if (f.lingkup === 'keluar' && p.status === 'AKTIF') return false;
    if (kunci && !daftarCsv(p.divisi).some((d) => kunci.includes(d.toLowerCase()))) return false;
    if (q !== '' && !p.nama.toLowerCase().includes(q) && !(p.hp ?? '').includes(q)) return false;
    return true;
  });
}

/** Active DW per HRIS division (match on kode or nama, case-insensitive); one DW counts in each of their divisions. */
export function hitungDwPerDivisi(
  pekerja: DwPekerja[],
  divisi: { id: number; kode: string; nama: string }[],
): Map<number, number> {
  const hasil = new Map<number, number>();
  const aktif = pekerja.filter((p) => p.status === 'AKTIF');
  for (const d of divisi) {
    const kunci = [d.kode.toLowerCase(), d.nama.toLowerCase()];
    const n = aktif.filter((p) => daftarCsv(p.divisi).some((x) => kunci.includes(x.toLowerCase()))).length;
    if (n > 0) hasil.set(d.id, n);
  }
  return hasil;
}

export interface IsianDw {
  nama: string;
  hp: string;
  gender: string;
  area: string;
  divisi: string[];
  posisi: string[];
  skill: string;
  status: string;
  catatan: string;
  bayarJenis: string;
  bayarBank: string;
  bayarNomor: string;
  bayarNama: string;
}

export const ISIAN_DW_KOSONG: IsianDw = {
  nama: '', hp: '', gender: '', area: '', divisi: [], posisi: [], skill: '', status: 'AKTIF', catatan: '',
  bayarJenis: 'BANK', bayarBank: '', bayarNomor: '', bayarNama: '',
};

export function isianDariPekerja(p: DwPekerja): IsianDw {
  return {
    nama: p.nama, hp: p.hp ?? '', gender: p.gender ?? '', area: p.area ?? '',
    divisi: daftarCsv(p.divisi), posisi: daftarCsv(p.posisi), skill: p.skill ?? '',
    status: p.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF', catatan: p.catatan ?? '',
    bayarJenis: p.bayarJenis ?? 'BANK', bayarBank: p.bayarBank ?? '', bayarNomor: p.bayarNomor ?? '', bayarNama: p.bayarNama ?? '',
  };
}

/** PUT replaces the whole worker, so `bank` (not edited here) travels from the stored row. */
export function badanDw(i: IsianDw, bankLama = ''): DwPekerjaBody {
  return {
    nama: i.nama.trim(), hp: i.hp.trim(), gender: i.gender, area: i.area.trim(), bank: bankLama,
    bayarJenis: i.bayarJenis, bayarBank: i.bayarJenis === 'BANK' ? i.bayarBank.trim() : '',
    bayarNomor: i.bayarNomor.trim(), bayarNama: i.bayarNama.trim(),
    divisi: i.divisi, posisi: i.posisi, skill: i.skill.trim(), status: i.status, catatan: i.catatan.trim(),
  };
}

// ---------------------------------------------------------------- requests, assignments, attendance
// Rules ported from the DW panel (deploy/dw, office-vue utils/dw.ts) so the
// screens decide the same way the server does; the server stays the judge.

export const STATUS_DW: Record<string, string> = {
  MENUNGGU: 'Menunggu HR', DISETUJUI: 'Disetujui', DITOLAK: 'Ditolak', BATAL: 'Dibatalkan', KEDALUWARSA: 'Lewat tanggal',
};
export const HADIR_DW: Record<string, string> = { HADIR: 'Hadir', TELAT: 'Telat', ALFA: 'Tidak hadir' };

/** Divisions this person may ask DW for: HRD any, a head only their own. */
export function divisiKuasaDw(peran: DwPeran, setting: DwSetting | null): string[] {
  const semua = pilihanDivisiDw(setting);
  return peran.hrd === 1 ? semua : semua.filter((d) => peran.divisi.includes(d));
}

/** HRD sees every row; a head only rows of their own divisions. */
export function barisDivisiku(divisi: string, peran: DwPeran): boolean {
  return peran.hrd === 1 || peran.admin === 1 || peran.divisi.includes(divisi);
}

/** A keterangan is mandatory at every door for everyone but HRD. */
export const catatanWajibDw = (peran: DwPeran) => peran.hrd !== 1;

export const ajuanHidup = (a: Pick<DwAjuan, 'status'>) => a.status === 'MENUNGGU' || a.status === 'DISETUJUI';

/** Attendance may be touched on approved rows by HRD or the head of the row's division. */
export function bolehKonfirmasiDw(a: DwAjuan, peran: DwPeran): boolean {
  return a.status === 'DISETUJUI' && (peran.hrd === 1 || peran.divisi.includes(a.divisi));
}

const menitJam = (j: string) => {
  const [h = 0, m = 0] = j.split(':').map(Number);
  return h * 60 + m;
};
const menitDurasi = (m: string, s: string) => {
  const a = menitJam(m);
  let b = menitJam(s);
  if (b <= a) b += 1440;
  return b - a;
};
export const durasiJamDw = (m: string, s: string) => Math.round((menitDurasi(m, s) / 60) * 10) / 10;

function bertindih(m1: string, s1: string, off: number, m2: string, s2: string): boolean {
  const a1 = menitJam(m1) + off;
  const b1 = a1 + menitDurasi(m1, s1);
  const a2 = menitJam(m2);
  const b2 = a2 + menitDurasi(m2, s2);
  return Math.max(a1, a2) < Math.min(b1, b2);
}

/** The live assignment of one worker that overlaps these hours, across the day before and after. */
export function bentrokOrangJam(ajuan: DwAjuan[], dwId: string, tgl: string, m: string, s: string, abaikan?: string): DwAjuan | null {
  const hari = [geserHariWib(tgl, -1), tgl, geserHariWib(tgl, 1)];
  return ajuan.find((a) => {
    if (a.dwId !== dwId || !ajuanHidup(a) || !hari.includes(a.tgl) || a.id === abaikan) return false;
    return bertindih(a.m, a.s, a.tgl === tgl ? 0 : a.tgl < tgl ? -1440 : 1440, m, s);
  }) ?? null;
}

/** Active workers of a division (and position when given), longest-idle first, as HRD rotates fairly. */
export function kandidatDw(pekerja: DwPekerja[], divisi: string, posisi: string): DwPekerja[] {
  const kapan = (p: DwPekerja) => (p.terakhirKerja ? Date.parse(`${p.terakhirKerja}T00:00:00Z`) : 0);
  return pekerja
    .filter((p) => p.status === 'AKTIF' && daftarCsv(p.divisi).includes(divisi) && (posisi === '' || daftarCsv(p.posisi).includes(posisi)))
    .sort((a, b) => kapan(a) - kapan(b) || a.nama.localeCompare(b.nama));
}

/** Cost estimate of one person for one shift: the position's tarif plus the long-shift bonus. HRD only. */
export function biayaSatuOrangDw(setting: DwSetting | null, posisi: string, m: string, s: string): number {
  const jamDasar = Number(setting?.jamDasar) > 0 ? Number(setting?.jamDasar) : 6;
  const tambahan = Number(setting?.tambahanPanjang) >= 0 && setting?.tambahanPanjang !== undefined ? Number(setting.tambahanPanjang) : 20000;
  return (Number(setting?.tarif?.[posisi]) || 0) + (durasiJamDw(m, s) > jamDasar ? tambahan : 0);
}

/** Total of the paid shifts: only ALFA is unpaid. */
export function biayaListDw(setting: DwSetting | null, list: DwAjuan[]): number {
  return list.filter((a) => a.hadir !== 'ALFA').reduce((n, a) => n + biayaSatuOrangDw(setting, a.posisi, a.m, a.s), 0);
}

export const rupiahDw = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;

/** How many live assignments already carry this request. */
export const terpenuhiDw = (ajuan: DwAjuan[], permintaanId: string) =>
  ajuan.filter((a) => a.permintaanId === permintaanId && ajuanHidup(a)).length;

/** wa.me link: 08… becomes 62…; '' when there is no usable number. */
export function tautanWa(hp: string | undefined): string {
  const d = (hp ?? '').replace(/\D+/g, '');
  if (d.length < 9) return '';
  return `https://wa.me/${d.startsWith('0') ? `62${d.slice(1)}` : d}`;
}

/** WhatsApp text to a DW about one approved shift. */
export function pesanWaDw(nama: string, a: DwAjuan): string {
  return `Halo ${nama}, ada shift DW ${labelTanggalPanjang(a.tgl)} jam ${a.m}-${a.s} di ${labelDivisiDw(a.divisi)}${a.posisi ? ` (${a.posisi})` : ''}. Mohon konfirmasi ya.`;
}

export const namaDw = (pekerja: DwPekerja[], id: string) => pekerja.find((p) => p.id === id)?.nama ?? '(DW dihapus)';

/** The overlap a 409 carries, or null for any other error. */
export function bentrokDari(e: unknown): DwBentrok | null {
  if (!(e instanceof ApiError) || e.code !== 'overlap') return null;
  return (e.details as { bentrok?: DwBentrok } | undefined)?.bentrok ?? {};
}

/** What waits for HRD: pending requests and pending assignments (Kotak keputusan, sidebar badge). */
export function menungguDw(data: DwOverview | null | undefined): { permintaan: DwPermintaan[]; ajuan: DwAjuan[] } {
  if (!data || data.peran.hrd !== 1) return { permintaan: [], ajuan: [] };
  return {
    permintaan: data.permintaan.filter((x) => x.status === 'MENUNGGU'),
    ajuan: data.ajuan.filter((a) => a.status === 'MENUNGGU'),
  };
}

/**
 * Approved shifts of a date range, for the roster grids. Silent on purpose:
 * no DW access or any failure just means no DW rows, never an error banner.
 */
export function useDwJadwal(dari: string, sampai: string) {
  const q = useQueryAman<DwJadwalRow[]>(
    ['kelola-dw-jadwal', dari, sampai],
    async () => {
      try {
        const r = await klien.get<{ rows: DwJadwalRow[] }>(`/dw/schedule?from=${dari}&to=${sampai}`);
        return (r.rows ?? []).filter((x) => x.hadir !== 'ALFA');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) throw e;
        return [];
      }
    },
    { enabled: dari !== '' && sampai !== '', staleTime: 60_000 },
  );
  return q.data ?? [];
}

/** Schedule rows of one division; `kunci` are the names the roster may know it by (kode, nama, the raw param). */
export function barisDwDivisi(rows: DwJadwalRow[], kunci: (string | undefined)[]): DwJadwalRow[] {
  const sah = kunci.filter((k): k is string => !!k).map((k) => k.toLowerCase());
  return sah.length === 0 ? [] : rows.filter((r) => sah.includes(r.divisi.toLowerCase()));
}

export type { DwAjuan, DwPermintaan };
