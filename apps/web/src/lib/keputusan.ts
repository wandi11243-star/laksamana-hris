import { humanAlasan } from '@laksamana/api';
import type {
  KoreksiAbsenRingkas,
  MetaHalaman,
  Pengajuan,
  PengajuanProfilAktif,
  QueueItem,
  RiwayatKoreksiResponse,
  RiwayatRosterResponse,
  UbahShiftRingkas,
} from '@laksamana/api';
import { klien } from './api';
import { useQueryAman } from './query-aman';
import { ambilSemuaPengajuan } from './pengajuan';

// Kotak keputusan: one HR inbox over the five queues that used to live on
// five screens. Each source keeps its own endpoint and decision flow; this
// file only reads what waits for HR and flattens it into one sorted list.

export type JenisKeputusan = 'absen' | 'koreksi' | 'pengajuan' | 'ubah' | 'profil';

export type ItemKeputusan =
  | { jenis: 'absen'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: QueueItem }
  | { jenis: 'koreksi'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: KoreksiAbsenRingkas }
  | { jenis: 'pengajuan'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: Pengajuan }
  | { jenis: 'ubah'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: UbahShiftRingkas }
  | { jenis: 'profil'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: PengajuanProfilAktif };

/** Order and labels of the tabs; the tint marks the kind everywhere (list chip, Beranda tile). */
export const JENIS_KEPUTUSAN: { jenis: JenisKeputusan; label: string; tint: string }[] = [
  { jenis: 'absen', label: 'Absen di luar ketentuan', tint: 'bg-coral-light' },
  { jenis: 'koreksi', label: 'Koreksi absen', tint: 'bg-teal-light' },
  { jenis: 'pengajuan', label: 'Cuti / izin / PH', tint: 'bg-rose-light' },
  { jenis: 'ubah', label: 'Ubah shift', tint: 'bg-yellow-light' },
  { jenis: 'profil', label: 'Perubahan profil', tint: 'bg-hairline-soft' },
];

export const labelJenis = (j: JenisKeputusan) => JENIS_KEPUTUSAN.find((x) => x.jenis === j)!.label;
export const tintJenis = (j: JenisKeputusan) => JENIS_KEPUTUSAN.find((x) => x.jenis === j)!.tint;

/**
 * Inbox order note per tab. Every queue now sorts by its own submit time,
 * so the oldest wait sits on top in every tab.
 */
export function catatanUrut(tab: string): string {
  if (tab === 'pengajuan') return 'Diurutkan per waktu pengajuan.';
  if (tab === 'semua') return 'Diurutkan per waktu pengajuan masing-masing antrean.';
  return 'Yang paling lama menunggu ada di atas.';
}

const JENIS_PENGAJUAN: Record<string, string> = { CUTI: 'Cuti', IZIN: 'Izin', PH: 'PH' };

/** Midnight WIB of a YYYY-MM-DD date; fallback sort key when diajukan_at is null (stale rows). */
function msTanggal(tgl: string): number {
  const t = Date.parse(`${tgl}T00:00:00+07:00`);
  return Number.isFinite(t) ? t : 0;
}

export function dariAbsen(q: QueueItem): ItemKeputusan {
  return {
    jenis: 'absen', id: q.id, nama: q.nama, divisi: q.divisi, tanggal: q.tanggal_kerja, waktu: q.waktu,
    ringkas: `${q.arah === 'MASUK' ? 'Masuk' : 'Pulang'} ${q.jam} · ${humanAlasan(q.alasan_antrean)}`, asli: q,
  };
}

export function dariKoreksi(k: KoreksiAbsenRingkas): ItemKeputusan {
  return {
    jenis: 'koreksi', id: k.id, nama: k.nama, divisi: k.divisi?.nama ?? '', tanggal: k.tanggal_kerja, waktu: k.diajukan_at,
    ringkas: `Lupa absen ${k.arah === 'MASUK' ? 'masuk' : 'pulang'}, minta ${k.jam}`, asli: k,
  };
}

export function dariPengajuan(p: Pengajuan): ItemKeputusan {
  const rentang = p.tgl_mulai === p.tgl_selesai ? p.tgl_mulai : `${p.tgl_mulai} s.d. ${p.tgl_selesai}`;
  return {
    jenis: 'pengajuan', id: p.id, nama: p.nama, divisi: '', tanggal: rentang, waktu: p.diajukan_at ?? msTanggal(p.tgl_mulai),
    ringkas: `${JENIS_PENGAJUAN[p.jenis] ?? p.jenis} ${p.hari} hari`, asli: p,
  };
}

export function dariUbah(u: UbahShiftRingkas): ItemKeputusan {
  return {
    jenis: 'ubah', id: u.id, nama: u.nama, divisi: u.divisi?.nama ?? '', tanggal: u.tanggal_kerja, waktu: u.diajukan_at,
    ringkas: `${u.shift_lama_kode} ke ${u.shift_baru_kode}`, asli: u,
  };
}

export function dariProfil(p: PengajuanProfilAktif): ItemKeputusan {
  return {
    jenis: 'profil', id: p.id, nama: p.nama, divisi: p.divisi ?? '', tanggal: '', waktu: p.diajukan_at,
    ringkas: p.field.length > 0 ? `Ubah ${p.field.join(', ')}` : 'Ubah data diri', asli: p,
  };
}

/**
 * Items waiting at either pending decision stage, per kind. Each query fails
 * on its own: one broken source never hides the other four.
 */
export function useKotakKeputusan(aktif = true) {
  const opsi = { enabled: aktif };
  const absen = useQueryAman(['keputusan', 'absen'], () => klien.get<QueueItem[]>('/hris/queue'), opsi);
  const pengajuan = useQueryAman(['keputusan', 'pengajuan'], async () => {
    const [menunggu, menungguHrd] = await Promise.all([
      ambilSemuaPengajuan({ status: 'MENUNGGU' }),
      ambilSemuaPengajuan({ status: 'MENUNGGU_HRD' }),
    ]);
    return [...new Map([...menunggu, ...menungguHrd].map((item) => [item.id, item])).values()];
  }, opsi);
  const koreksi = useQueryAman(['keputusan', 'koreksi'], () =>
    klien.halaman<RiwayatKoreksiResponse['data'], MetaHalaman & { menunggu_hr: KoreksiAbsenRingkas[] }>(
      '/hris/kelola/koreksi-absen?status=MENUNGGU&per_page=1'), opsi);
  const ubah = useQueryAman(['keputusan', 'ubah'], () =>
    klien.halaman<RiwayatRosterResponse['data'], MetaHalaman>('/hris/kelola/roster/riwayat?per_page=1'), opsi);
  const profil = useQueryAman(['keputusan', 'profil'], () =>
    klien.halaman<PengajuanProfilAktif[], MetaHalaman>('/hris/kelola/perubahan-profil?status=MENUNGGU&per_page=100'), opsi);

  const sumber = { absen, koreksi, pengajuan, ubah, profil } as const;
  const per: Record<JenisKeputusan, ItemKeputusan[]> = {
    absen: (absen.data ?? []).map(dariAbsen),
    koreksi: (koreksi.data?.meta?.menunggu_hr ?? []).map(dariKoreksi),
    pengajuan: (pengajuan.data ?? []).map(dariPengajuan),
    ubah: (ubah.data?.data?.menunggu_hr ?? []).map(dariUbah),
    profil: (profil.data?.data ?? []).map(dariProfil),
  };
  // Oldest by each queue's own submit time first. Leave rows with a null
  // diajukan_at (stale data) fall back to the leave start date. Never sort
  // by `berubah`: it is a version token, not a clock.
  const semua = Object.values(per).flat().sort((a, b) => a.waktu - b.waktu);
  const memuat = Object.values(sumber).some((q) => q.isPending);
  const gagal = (Object.keys(sumber) as JenisKeputusan[]).filter((j) => sumber[j].isError);
  const segarkan = () => {
    for (const q of Object.values(sumber)) void q.refetch();
  };
  return { per, semua, memuat, gagal, segarkan };
}

/** Waiting count for the Kelola menu badge; undefined until every source answered. */
export function useJumlahKeputusan(aktif = true): number | undefined {
  const k = useKotakKeputusan(aktif);
  return k.memuat ? undefined : k.semua.length;
}
