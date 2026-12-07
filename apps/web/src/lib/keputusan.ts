import { useQueryClient } from '@tanstack/react-query';
import { humanAlasan } from '@laksamana/api';
import type {
  DwAjuan,
  DwPermintaan,
  KoreksiAbsenRingkas,
  MetaHalaman,
  Pengajuan,
  PengajuanProfilAktif,
  JumlahKeputusanResponse,
  QueueItem,
  RiwayatKoreksiResponse,
  RiwayatRosterResponse,
  UbahShiftRingkas,
} from '@laksamana/api';
import { ApiError, klien } from './api';
import { KUNCI_DW, labelDivisiDw, menungguDw, namaDw, useDw } from './dw';
import { useQueryAman } from './query-aman';
import { ambilSemuaPengajuan } from './pengajuan';
import { daftarLembur, daftarKlaim } from './payroll-api';
import type { PengajuanLembur } from './lembur/aturan';
import { LABEL_KATEGORI, type PengajuanKlaim } from './klaim/aturan';

// Kotak keputusan: one HR inbox over the queues that used to live on
// separate screens. Each source keeps its own endpoint and decision flow; this
// file only reads what waits for decisions and flattens it into one sorted list.

export type JenisKeputusan = 'absen' | 'koreksi' | 'pengajuan' | 'ubah' | 'profil' | 'lembur' | 'klaim' | 'dw';

/** A DW item is either a head's request (count only, HRD names the people) or one named assignment. */
export type AsliDw = { tipe: 'permintaan'; x: DwPermintaan } | { tipe: 'ajuan'; a: DwAjuan };

export type ItemKeputusan =
  | { jenis: 'absen'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: QueueItem }
  | { jenis: 'koreksi'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: KoreksiAbsenRingkas }
  | { jenis: 'pengajuan'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: Pengajuan }
  | { jenis: 'ubah'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: UbahShiftRingkas }
  | { jenis: 'profil'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: PengajuanProfilAktif }
  | { jenis: 'lembur'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: PengajuanLembur }
  | { jenis: 'klaim'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: PengajuanKlaim }
  | { jenis: 'dw'; id: string; nama: string; divisi: string; tanggal: string; waktu: number; ringkas: string; asli: AsliDw };

/** Order and labels of the tabs; the tint marks the kind everywhere (list chip, Beranda tile). */
export const JENIS_KEPUTUSAN: { jenis: JenisKeputusan; label: string; tint: string }[] = [
  { jenis: 'absen', label: 'Absen di luar ketentuan', tint: 'bg-coral-light' },
  { jenis: 'koreksi', label: 'Koreksi absen', tint: 'bg-teal-light' },
  { jenis: 'pengajuan', label: 'Cuti / izin / PH', tint: 'bg-rose-light' },
  { jenis: 'ubah', label: 'Ubah shift', tint: 'bg-yellow-light' },
  { jenis: 'profil', label: 'Perubahan profil', tint: 'bg-hairline-soft' },
  { jenis: 'lembur', label: 'Lembur', tint: 'bg-brand-orange-light' },
  { jenis: 'klaim', label: 'Klaim', tint: 'bg-lilac-light' },
  { jenis: 'dw', label: 'Pekerja harian', tint: 'bg-mint-light' },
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

function duaBulanRun(): [string, string] {
  const k = new Date();
  const b1 = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
  k.setDate(1);
  k.setMonth(k.getMonth() - 1);
  const b0 = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
  return [b0, b1];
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

export function dariLembur(l: PengajuanLembur): ItemKeputusan {
  return {
    jenis: 'lembur',
    id: l.id,
    nama: l.oleh,
    divisi: '',
    tanggal: l.tanggal,
    waktu: msTanggal(l.tanggal),
    ringkas: `${l.jam} jam (Rp${Math.round(l.nominal).toLocaleString('id-ID')}) · ${l.alasan}`,
    asli: l,
  };
}

export function dariKlaim(k: PengajuanKlaim): ItemKeputusan {
  const kat = LABEL_KATEGORI[k.kategori] ?? k.kategori;
  return {
    jenis: 'klaim',
    id: k.id,
    nama: k.oleh,
    divisi: '',
    tanggal: k.tanggal,
    waktu: msTanggal(k.tanggal),
    ringkas: `${kat} Rp${Math.round(k.nominal).toLocaleString('id-ID')}`,
    asli: k,
  };
}

/** What waits for HRD in the DW module: pending requests and pending named assignments. */
export function itemDw(data: Parameters<typeof menungguDw>[0]): ItemKeputusan[] {
  if (!data) return [];
  const { permintaan, ajuan } = menungguDw(data);
  return [
    ...permintaan.map((x): ItemKeputusan => ({
      jenis: 'dw', id: x.id, nama: `Permintaan ${labelDivisiDw(x.divisi)}`, divisi: labelDivisiDw(x.divisi), tanggal: x.tgl, waktu: x.dibuatAt,
      ringkas: `Minta ${x.jumlah} orang · ${x.m}–${x.s}${x.posisi ? ` · ${x.posisi}` : ''}`, asli: { tipe: 'permintaan', x },
    })),
    ...ajuan.map((a): ItemKeputusan => ({
      jenis: 'dw', id: a.id, nama: namaDw(data.pekerja, a.dwId), divisi: labelDivisiDw(a.divisi), tanggal: a.tgl, waktu: a.dibuatAt,
      ringkas: `Ajuan DW · ${a.m}–${a.s}${a.posisi ? ` · ${a.posisi}` : ''}`, asli: { tipe: 'ajuan', a },
    })),
  ];
}

/**
 * Items waiting at either pending decision stage, per kind. Each query fails
 * on its own: one broken source never hides the other.
 */
export function useKotakKeputusan(aktif = true) {
  const qc = useQueryClient();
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

  const lembur = useQueryAman(['keputusan', 'lembur'], async () => {
    const [b0, b1] = duaBulanRun();
    try {
      const [d0, d1] = await Promise.all([
        daftarLembur(b0).catch((e) => (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden') ? [] : Promise.reject(e))),
        daftarLembur(b1).catch((e) => (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden') ? [] : Promise.reject(e))),
      ]);
      const unik = [...new Map([...d0, ...d1].map((item) => [item.id, item])).values()];
      return unik.filter((i) => i.status === 'menunggu-kepala' || i.status === 'menunggu-hr');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden')) return [];
      throw e;
    }
  }, opsi);

  const klaim = useQueryAman(['keputusan', 'klaim'], async () => {
    const [b0, b1] = duaBulanRun();
    try {
      const [d0, d1] = await Promise.all([
        daftarKlaim(b0).catch((e) => (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden') ? [] : Promise.reject(e))),
        daftarKlaim(b1).catch((e) => (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden') ? [] : Promise.reject(e))),
      ]);
      const unik = [...new Map([...d0, ...d1].map((item) => [item.id, item])).values()];
      return unik.filter((i) => i.status === 'menunggu-kepala' || i.status === 'menunggu-hr');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 403 || e.code === 'forbidden')) return [];
      throw e;
    }
  }, opsi);

  // No DW access (403) arrives as null data: an empty tab, never an error.
  const dw = useDw(aktif);
  const sumber = { absen, koreksi, pengajuan, ubah, profil, lembur, klaim, dw } as const;
  const per: Record<JenisKeputusan, ItemKeputusan[]> = {
    absen: (absen.data ?? []).map(dariAbsen),
    koreksi: (koreksi.data?.meta?.menunggu_hr ?? []).map(dariKoreksi),
    pengajuan: (pengajuan.data ?? []).map(dariPengajuan),
    ubah: (ubah.data?.data?.menunggu_hr ?? []).map(dariUbah),
    profil: (profil.data?.data ?? []).map(dariProfil),
    lembur: (lembur.data ?? []).map(dariLembur),
    klaim: (klaim.data ?? []).map(dariKlaim),
    dw: itemDw(dw.data),
  };
  // Oldest by each queue's own submit time first. Leave rows with a null
  // diajukan_at (stale data) fall back to the leave start date. Never sort
  // by `berubah`: it is a version token, not a clock.
  const semua = Object.values(per).flat().sort((a, b) => a.waktu - b.waktu);
  const memuat = Object.values(sumber).some((q) => q.isPending);
  const gagal = (Object.keys(sumber) as JenisKeputusan[]).filter((j) => sumber[j].isError);
  // Invalidating the whole ['keputusan'] prefix refetches the active lists and
  // also the sidebar badge count (['keputusan', 'jumlah']).
  const segarkan = () => {
    void qc.invalidateQueries({ queryKey: ['keputusan'] });
    void qc.invalidateQueries({ queryKey: KUNCI_DW });
  };
  return { per, semua, memuat, gagal, segarkan, dwAda: dw.data != null };
}

/**
 * Waiting count for the Kelola menu badge: one cheap request instead of
 * loading every inbox list. undefined while loading or on failure (no badge).
 * Shares the ['keputusan'] key prefix so decisions refresh it via segarkan().
 */
export function useJumlahKeputusan(aktif = true): number | undefined {
  const q = useJumlahRinci(aktif);
  return q.isSuccess ? q.data.total : undefined;
}

/** Waiting count per decision kind (HR / Kelola). */
export function useJumlahRinci(aktif: boolean) {
  return useQueryAman(
    ['keputusan', 'jumlah'],
    () => klien.get<JumlahKeputusanResponse['data']>('/hris/kelola/keputusan/jumlah'),
    { enabled: aktif, staleTime: 60_000 },
  );
}

/** DW who punched on a day without an assignment, waiting for HRD; 0 while loading, failed or on old servers. */
export function useJumlahDwDadakan(aktif = true): number {
  const q = useJumlahRinci(aktif);
  return q.isSuccess ? (q.data.dw_dadakan ?? 0) : 0;
}

/** DW attendance corrections waiting for HRD; 0 while loading, failed or on old servers. */
export function useJumlahDwKoreksi(aktif = true): number {
  const q = useJumlahRinci(aktif);
  return q.isSuccess ? (q.data.dw_koreksi ?? 0) : 0;
}
