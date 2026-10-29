import type { MetaHalaman, Pengajuan } from '@laksamana/api';
import { klien } from './api';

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
