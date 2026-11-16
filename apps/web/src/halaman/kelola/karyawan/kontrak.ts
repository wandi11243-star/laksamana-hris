import type { Karyawan, KaryawanDetail } from '@laksamana/api';
import { hariIniWib as hariIniWibPusat, selisihHariWib } from '../../../lib/tanggal-wib';

// Contract between the employee list, the add wizard and the exit flow
// (Claude) and the profile page with its four tabs (Codex). Shared pure
// helpers live here so the list badge and the profile checklist agree.

/** Query keys shared with the rest of Kelola. */
export const KUNCI_KARYAWAN = {
  daftar: ['kelola-karyawan'],
  detail: (userId: string) => ['kelola-karyawan-detail', userId],
} as const;

/** One missing piece of an employee record, with the profile tab that fixes it. */
export interface Kekurangan {
  kunci: string;
  label: string;
  tab: 'pekerjaan' | 'pribadi';
}

const DICEK: { kunci: string; label: string; tab: Kekurangan['tab']; ada: (k: Karyawan) => boolean }[] = [
  { kunci: 'divisi', label: 'Divisi belum dipetakan', tab: 'pekerjaan', ada: (k) => k.divisi !== null },
  { kunci: 'jabatan', label: 'Jabatan belum dipetakan', tab: 'pekerjaan', ada: (k) => k.jabatan !== null },
  { kunci: 'tanggal_gabung', label: 'Tanggal gabung belum diisi', tab: 'pekerjaan', ada: (k) => !!k.tanggal_gabung },
  { kunci: 'nik', label: 'NIK belum diisi', tab: 'pribadi', ada: (k) => !!k.nik },
  { kunci: 'jenis_kelamin', label: 'Jenis kelamin belum diisi', tab: 'pribadi', ada: (k) => !!k.jenis_kelamin },
  { kunci: 'tanggal_lahir', label: 'Tanggal lahir belum diisi', tab: 'pribadi', ada: (k) => !!k.tanggal_lahir },
  { kunci: 'alamat', label: 'Alamat belum diisi', tab: 'pribadi', ada: (k) => !!k.alamat },
  { kunci: 'kontak_darurat', label: 'Kontak darurat belum diisi', tab: 'pribadi', ada: (k) => !!k.kontak_darurat_nama && !!k.kontak_darurat_hp },
  { kunci: 'no_hp', label: 'Nomor HP belum diisi', tab: 'pribadi', ada: (k) => !!k.no_hp },
];

/** Data completeness (not a performance score): filled checks out of all, plus what is missing. */
export function kelengkapan(k: Karyawan): { isi: number; total: number; kurang: Kekurangan[] } {
  const kurang = DICEK.filter((c) => !c.ada(k)).map(({ kunci, label, tab }) => ({ kunci, label, tab }));
  return { isi: DICEK.length - kurang.length, total: DICEK.length, kurang };
}

/** Today in WIB as YYYY-MM-DD. */
export function hariIniWib(): string {
  return hariIniWibPusat();
}

/** Whole days from today (WIB) to `tgl`; negative when it has passed. null without a date. */
export function sisaHari(tgl: string | null | undefined): number | null {
  if (!tgl) return null;
  const sisa = selisihHariWib(hariIniWib(), tgl.slice(0, 10));
  return Number.isFinite(sisa) ? sisa : null;
}

/** "12 hari lagi", "hari ini", "lewat 3 hari". */
export function teksSisa(hari: number): string {
  if (hari === 0) return 'Hari ini';
  return hari > 0 ? `${hari} hari lagi` : `Lewat ${-hari} hari`;
}

/** Profile header "Proses keluar" (Claude): the exit dialog with its impact list. */
export interface PropsProsesKeluar {
  karyawan: KaryawanDetail;
  terbuka: boolean;
  tutup: () => void;
  /** After a successful exit or an undone exit: the profile reloads. */
  tersimpan: () => void;
  /** Optional prefill (e.g. "Akhiri" from the Kontrak tab: KONTRAK_HABIS on the contract end date). */
  awalan?: { tanggal?: string; alasan?: string };
}

/** Profile route element (Codex): reads :userId and renders the five tabs. */
export type TabProfil = 'ringkasan' | 'pekerjaan' | 'kontrak' | 'dokumen' | 'pribadi' | 'riwayat' | 'gaji';

/** Employment status codes as HR reads them (list filter, badges, profile). */
export const LABEL_STATUS_KERJA: Record<string, string> = { PROBATION: 'Percobaan', KONTRAK: 'Kontrak', TETAP: 'Tetap', MAGANG: 'Magang' };

export function labelStatusKerja(status?: string | null): string {
  return status ? (LABEL_STATUS_KERJA[status] ?? status) : '';
}

/** Division kind: shift-based teams follow the roster, office teams keep fixed hours. */
export function labelJenisDivisi(jenis?: string | null): string {
  return jenis === 'shift' ? 'Kerja shift (ikut roster)' : jenis === 'kantor' ? 'Jam kantor' : (jenis ?? '');
}
