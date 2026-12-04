import { GRUP_KELOLA } from '../komponen/hubKelola';

// The HRIS pages Kelola Akses can close for one person. A page's key is its
// own path; `rute` lists every path that belongs to it. Closing only hides a
// page here, the server still decides what each request may do. Beranda and
// Profil stay open so nobody is left without a way in or out.

export interface HalamanAkses {
  kunci: string;
  label: string;
  rute: string[];
  /** Matches the path itself only (a section home such as /kelola). */
  persis?: boolean;
}

export interface GrupHalaman {
  judul: string;
  halaman: HalamanAkses[];
}

const h = (kunci: string, label: string, ...lain: string[]): HalamanAkses => ({ kunci, label, rute: [kunci, ...lain] });

export const HALAMAN_KRU: HalamanAkses[] = [
  h('/absen', 'Absen'),
  h('/jadwal', 'Jadwal dan roster tim', '/kalender', '/roster'),
  h('/pengajuan', 'Pengajuan'),
  h('/persetujuan', 'Persetujuan'),
  h('/riwayat', 'Riwayat'),
  h('/slip', 'Slip gaji'),
  h('/lembur', 'Lembur'),
  h('/klaim', 'Klaim'),
  h('/direktori', 'Direktori'),
  h('/pengumuman', 'Pengumuman'),
  h('/tiket', 'Tiket'),
  h('/skor', 'Skor'),
  h('/permintaan-tenaga', 'Permintaan tenaga'),
];

/** What a Pekerja Harian login can be closed out of. */
export const HALAMAN_DW: HalamanAkses[] = [
  h('/absen', 'Absen'),
  h('/jadwal-saya', 'Jadwal saya'),
  h('/riwayat', 'Riwayat'),
  h('/upah-saya', 'Upah saya'),
];

/** The Kelola sidebar, group by group. Kelola Akses itself can never be closed. */
export function grupHalamanKelola(): GrupHalaman[] {
  return GRUP_KELOLA.map((g) => ({
    judul: g.judul,
    halaman: g.item
      .filter((i) => !i.hanyaSuper)
      .map((i) => ({ kunci: i.ke, label: i.label, rute: [i.ke, ...(i.juga ?? [])], persis: i.akhir })),
  }));
}

function semuaHalaman(): HalamanAkses[] {
  return [...HALAMAN_KRU, ...HALAMAN_DW, ...grupHalamanKelola().flatMap((g) => g.halaman)];
}

/** The page a path belongs to; the longest matching route wins. */
export function halamanDari(pathname: string): HalamanAkses | undefined {
  const jalur = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  let hasil: HalamanAkses | undefined;
  let panjang = 0;
  for (const p of semuaHalaman()) {
    for (const r of p.rute) {
      const cocok = jalur === r || (!p.persis && jalur.startsWith(`${r}/`));
      if (cocok && r.length > panjang) {
        hasil = p;
        panjang = r.length;
      }
    }
  }
  return hasil;
}

export function tertutup(pathname: string, ditutup: readonly string[] | undefined): boolean {
  if (!ditutup || ditutup.length === 0) return false;
  const p = halamanDari(pathname);
  return p !== undefined && ditutup.includes(p.kunci);
}
