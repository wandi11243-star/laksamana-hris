import type { KoreksiAbsenDetail, Pengajuan, PersetujuanResponse, UbahShiftDetail } from '@laksamana/api';
import { useSyncExternalStore } from 'react';
import { klien } from './api';
import { useJumlahRinci, JENIS_KEPUTUSAN } from './keputusan';
import { useQueryAman } from './query-aman';
import { useToday } from './today';

// Crew Inbox: status updates on the user's own requests (derived from the
// request lists, no server notification store) and the approvals waiting
// for them. "Read" is a per-device timestamp: a convenience, not a record.

export interface Notifikasi {
  id: string;
  judul: string;
  isi: string;
  oleh: string;
  waktu: number;
  status: 'DISETUJUI' | 'DITOLAK' | 'MENUNGGU_HRD';
  ke: string;
}

const LABEL_JENIS: Record<string, string> = { CUTI: 'Cuti', PH: 'PH', IZIN: 'Izin', SAKIT: 'Sakit' };

function tanggal(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T00:00:00`));
}

function rentang(a: string, b: string): string {
  return a === b ? tanggal(a) : `${tanggal(a)} – ${tanggal(b)}`;
}

const STATUS_TEKS = { DISETUJUI: 'disetujui', DITOLAK: 'ditolak', MENUNGGU_HRD: 'disetujui kepala, menunggu HRD' } as const;

/** Pure: notifications from the request lists, newest first. */
export function susunNotifikasi(
  saya: string,
  pengajuan: Pengajuan[],
  ubah: UbahShiftDetail[],
  koreksi: KoreksiAbsenDetail[],
): Notifikasi[] {
  const out: Notifikasi[] = [];
  for (const p of pengajuan) {
    if (p.user_id !== saya) continue;
    if (p.status !== 'DISETUJUI' && p.status !== 'DITOLAK' && p.status !== 'MENUNGGU_HRD') continue;
    const olehHrd = p.status !== 'MENUNGGU_HRD' && (p.hrd_at ?? 0) > 0;
    const waktu = olehHrd ? (p.hrd_at ?? 0) : (p.head_at ?? 0) || (p.hrd_at ?? 0);
    if (waktu <= 0) continue;
    const jenis = p.izin_jenis_nama || LABEL_JENIS[p.jenis] || p.jenis;
    out.push({
      id: `pengajuan-${p.id}-${p.status}`,
      judul: `${jenis} ${STATUS_TEKS[p.status]}`,
      isi: rentang(p.tgl_mulai, p.tgl_selesai),
      oleh: olehHrd ? p.hrd_oleh : p.head_oleh,
      waktu,
      status: p.status,
      ke: '/pengajuan',
    });
  }
  for (const u of ubah) {
    if (u.user_id !== saya || (u.status !== 'DISETUJUI' && u.status !== 'DITOLAK') || !u.diputus_at) continue;
    out.push({
      id: `ubah-${u.id}-${u.status}`,
      judul: `Ubah shift ${STATUS_TEKS[u.status]}`,
      isi: `${tanggal(u.tanggal_kerja)} · ${u.shift_lama?.kode ?? '–'} → ${u.shift_baru?.kode ?? '–'}`,
      oleh: u.diputus_oleh ?? '',
      waktu: u.diputus_at,
      status: u.status,
      ke: '/pengajuan',
    });
  }
  for (const k of koreksi) {
    if (k.user_id !== saya || (k.status !== 'DISETUJUI' && k.status !== 'DITOLAK') || !k.diputus_at) continue;
    out.push({
      id: `koreksi-${k.id}-${k.status}`,
      judul: `Koreksi absen ${STATUS_TEKS[k.status]}`,
      isi: `${tanggal(k.tanggal_kerja)} · ${k.arah === 'MASUK' ? 'Masuk' : 'Pulang'} ${k.jam}`,
      oleh: k.diputus_oleh ?? '',
      waktu: k.diputus_at,
      status: k.status,
      ke: '/pengajuan',
    });
  }
  return out.sort((a, b) => b.waktu - a.waktu);
}

// ------------------------------------------------------------ read marker

const pendengar = new Set<() => void>();
const kunciBaca = (id: string) => `inbox-dibaca:${id}`;

function bacaTanda(id: string): number {
  try {
    return Number(localStorage.getItem(kunciBaca(id)) ?? '0') || 0;
  } catch {
    return 0;
  }
}

export function tandaiDibaca(id: string, waktu = Date.now()): void {
  try {
    localStorage.setItem(kunciBaca(id), String(waktu));
  } catch {
    // Private mode: the badge simply stays.
  }
  for (const f of pendengar) f();
}

function useTandaBaca(id: string): number {
  return useSyncExternalStore(
    (f) => {
      pendengar.add(f);
      return () => pendengar.delete(f);
    },
    () => bacaTanda(id),
  );
}

// ------------------------------------------------------------ hooks

export function useNotifikasi(nyala = true) {
  const today = useToday();
  const saya = today.data?.siapa?.id ?? '';
  const aktif = nyala && saya !== '';
  const pengajuan = useQueryAman(['pengajuan'], () => klien.get<Pengajuan[]>('/hris/requests'), { enabled: aktif });
  const ubah = useQueryAman(['ubah-shift'], () => klien.get<UbahShiftDetail[]>('/hris/tim/ubah-shift?per_page=20'), { enabled: aktif });
  const koreksi = useQueryAman(['koreksi-absen'], () => klien.get<KoreksiAbsenDetail[]>('/hris/tim/koreksi-absen?per_page=20'), { enabled: aktif });
  const dibaca = useTandaBaca(saya);
  const daftar = susunNotifikasi(saya, pengajuan.data ?? [], ubah.data ?? [], koreksi.data ?? []);
  return {
    saya,
    daftar,
    dibaca,
    belumDibaca: daftar.filter((n) => n.waktu > dibaca).length,
    memuat: pengajuan.isPending || ubah.isPending || koreksi.isPending,
    gagal: pengajuan.isError && ubah.isError && koreksi.isError,
    muatUlang: () => {
      void pengajuan.refetch();
      void ubah.refetch();
      void koreksi.refetch();
    },
  };
}

export interface KategoriSetuju {
  kunci: string;
  label: string;
  jumlah: number;
  ke: string;
}

/**
 * Approvals waiting for this user: a head or wakil decides from the crew
 * Persetujuan page, HR from Kelola's decision box. Empty for everyone else.
 */
export function usePerluPersetujuan(nyala = true) {
  const today = useToday();
  const t = today.data;
  const kepala = nyala && (t?.lingkup === 'divisi' || (t?.mewakili ?? []).length > 0);
  const hr = nyala && (t?.bolehKelola === true || t?.lingkup === 'semua');
  const tim = useQueryAman(['persetujuan'], () => klien.get<PersetujuanResponse>('/hris/tim/persetujuan'), {
    enabled: kepala && !hr,
  });
  const rinci = useJumlahRinci(hr);
  let kategori: KategoriSetuju[] = [];
  if (hr) {
    const d = rinci.data;
    kategori = JENIS_KEPUTUSAN.map((j) => {
      const n = d ? (j.jenis === 'dw' ? (d.dw_dadakan ?? 0) + (d.dw_koreksi ?? 0) : (d[j.jenis] ?? 0)) : 0;
      return { kunci: j.jenis, label: j.label, jumlah: n, ke: `/kelola/keputusan?jenis=${j.jenis}` };
    });
  } else if (kepala) {
    const d = tim.data;
    kategori = [
      { kunci: 'pengajuan', label: 'Cuti / izin / PH', jumlah: d?.pengajuan.length ?? 0, ke: '/persetujuan' },
      { kunci: 'koreksi', label: 'Koreksi absen', jumlah: d?.koreksi.length ?? 0, ke: '/persetujuan' },
      { kunci: 'ubah', label: 'Ubah shift', jumlah: d?.ubah_shift.length ?? 0, ke: '/persetujuan' },
    ];
  }
  return {
    bolehMenyetujui: kepala || hr,
    kategori,
    total: kategori.reduce((s, k) => s + k.jumlah, 0),
    memuat: hr ? rinci.isPending : kepala ? tim.isPending : false,
  };
}

/** Badge on the Inbox tab: unread notifications + waiting approvals. */
export function useJumlahInbox(nyala = true): number {
  const n = useNotifikasi(nyala);
  const s = usePerluPersetujuan(nyala);
  return nyala ? n.belumDibaca + s.total : 0;
}
