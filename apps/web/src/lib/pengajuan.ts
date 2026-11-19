import type { JenisIzin, MetaHalaman, Pengajuan } from '@laksamana/api';
import { klien } from './api';
import { useQueryAman } from './query-aman';

export const KUNCI_IZIN_JENIS = ['izin-jenis'] as const;

/** Active izin kinds for crew and Kelola reviewers (GET /hris/izin-jenis). */
export function useJenisIzin(aktif = true) {
  return useQueryAman<JenisIzin[]>(
    [...KUNCI_IZIN_JENIS],
    () => klien.get<JenisIzin[]>('/hris/izin-jenis'),
    { enabled: aktif, staleTime: 60_000 },
  );
}

/** Find the matching JenisIzin for an IZIN request by id, falling back to name. */
export function cariJenisIzin(item: Pengajuan, daftar: JenisIzin[] | undefined): JenisIzin | null {
  if (item.jenis !== 'IZIN' || !daftar || daftar.length === 0) return null;
  if (item.izin_jenis_id) {
    const cocokId = daftar.find((j) => j.id === item.izin_jenis_id);
    if (cocokId) return cocokId;
  }
  if (item.izin_jenis_nama) {
    const target = item.izin_jenis_nama.trim().toLowerCase();
    const cocokNama = daftar.find((j) => j.nama.trim().toLowerCase() === target);
    if (cocokNama) return cocokNama;
  }
  return null;
}

/** Fetch all rows for server-supported filters, following pages when metadata exists. */
export async function ambilSemuaPengajuan(filtir: { status?: string; jenis?: string } = {}): Promise<Pengajuan[]> {
  const perPage = 100;
  const semua: Pengajuan[] = [];
  let halaman = 1;

  while (true) {
    const q = new URLSearchParams({ page: String(halaman), per_page: String(perPage) });
    if (filtir.status) q.set('status', filtir.status);
    if (filtir.jenis) q.set('jenis', filtir.jenis);
    const hasil = await klien.halaman<Pengajuan[], Partial<MetaHalaman>>(`/hris/requests?${q}`);
    const baris = hasil.data ?? [];
    semua.push(...baris);

    const total = hasil.meta?.total;
    const perHalaman = hasil.meta?.per_page ?? perPage;
    if (total == null || semua.length >= total || perHalaman <= 0 || baris.length === 0) break;
    halaman += 1;
  }

  return semua;
}
