import { labelAsalKarir, type Lowongan, type PermintaanTenaga } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import type { AksiMenu } from './dw/MenuAksi';
import { daftarBelumDiisi } from './kelengkapan-lowongan';
import { labelLevel } from './level-rekrutmen';
import { IkonStatusRekrutmen, labelStatusRekrutmen, statusPermintaan, TINT_STATUS_REKRUTMEN } from './rekrutmen-status';
import { ringkasLama } from './waktu-rekrutmen';

/**
 * One position HR works on. A request has no vacancy until it is approved, and
 * a duplicated vacancy has no request, so either side can be missing.
 */
export interface Pengajuan {
  id: string;
  m?: PermintaanTenaga;
  l?: Lowongan;
}

type Golongan = 'MENUNGGU' | 'DRAF' | 'TERBIT' | 'DITUNDA' | 'SELESAI' | 'DITOLAK' | 'KUMPULAN';
export type Saringan = 'BELUM' | Golongan;

/** `selalu`: shown even at zero. The others appear only when they hold something. */
export const SARINGAN: ReadonlyArray<{ kode: Saringan; label: string; selalu: boolean }> = [
  { kode: 'BELUM', label: 'Belum selesai', selalu: true },
  { kode: 'MENUNGGU', label: 'Menunggu persetujuan', selalu: true },
  { kode: 'DRAF', label: 'Draf', selalu: true },
  { kode: 'TERBIT', label: 'Terbit', selalu: true },
  { kode: 'DITUNDA', label: 'Ditunda', selalu: false },
  { kode: 'SELESAI', label: 'Selesai', selalu: true },
  { kode: 'DITOLAK', label: 'Ditolak / batal', selalu: false },
  { kode: 'KUMPULAN', label: 'Kumpulan CV', selalu: false },
];

const BELUM: Golongan[] = ['MENUNGGU', 'DRAF', 'TERBIT', 'DITUNDA'];
const URUTAN = SARINGAN.map((s) => s.kode);

const statusnya = ({ m, l }: Pengajuan): string => l?.status ?? (m ? statusPermintaan(m) : '');

export function golongan(p: Pengajuan): Golongan {
  if (p.l?.kumpulan) return 'KUMPULAN';
  const status = statusnya(p);
  if (status === 'DITOLAK' || status === 'DIBATALKAN') return 'DITOLAK';
  if (status === 'MENUNGGU_HR' || status === 'MENUNGGU_SETUJU' || status === 'DIKEMBALIKAN') return 'MENUNGGU';
  if (status === 'TUTUP') return 'SELESAI';
  if (p.m?.ditunda) return 'DITUNDA';
  return status === 'BUKA' ? 'TERBIT' : 'DRAF';
}

export function cocokSaring(p: Pengajuan, saring: Saringan): boolean {
  const g = golongan(p);
  return saring === 'BELUM' ? BELUM.includes(g) : g === saring;
}

/** Requests with their vacancy, then vacancies without a request; what needs HR first comes first. */
export function gabung(permintaan: PermintaanTenaga[], lowongan: Lowongan[]): Pengajuan[] {
  const milik = new Map(lowongan.filter((l) => l.permintaan_id).map((l) => [l.permintaan_id, l]));
  const ada = new Set(permintaan.map((m) => m.id));
  return [
    ...permintaan.map((m) => ({ id: m.id, m, l: milik.get(m.id) })),
    ...lowongan.filter((l) => !l.permintaan_id || !ada.has(l.permintaan_id)).map((l) => ({ id: l.id, l })),
  ].sort((a, b) => URUTAN.indexOf(golongan(a)) - URUTAN.indexOf(golongan(b)));
}

export const posisiPengajuan = ({ m, l }: Pengajuan): string => l?.posisi ?? m?.posisi ?? '';

export const unitPengajuan = ({ m, l }: Pengajuan): string => l?.divisi_nama || m?.divisi_nama || l?.divisi || m?.divisi || '';

export function keteranganPengajuan(p: Pengajuan): string {
  if (p.l?.kumpulan) return 'Tempat menyimpan CV';
  return [
    unitPengajuan(p) || 'Divisi belum diisi',
    (p.l?.jenis_kerja ?? p.m?.jenis_kerja) === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan',
    labelLevel(p.m?.level),
  ].filter(Boolean).join(' · ');
}

/** Hired against wanted, the same in the table and on the card. */
export const terisiPengajuan = ({ m, l }: Pengajuan): string =>
  `${l?.diterima ?? m?.pemenuhan?.terisi ?? 0}/${l?.jumlah ?? m?.jumlah_final ?? m?.jumlah ?? 0}`;

/** What is left for HR. `penting` marks what waits on someone. */
export function perluDilakukan(p: Pengajuan): { teks: string; penting: boolean } {
  const { m, l } = p;
  const catatan = m?.penyetuju_nota || m?.hr_nota;
  if (l?.kumpulan) return { teks: 'Tidak ada', penting: false };
  switch (statusnya(p)) {
    case 'MENUNGGU_HR': return { teks: 'Periksa permintaan ini', penting: true };
    case 'MENUNGGU_SETUJU': return { teks: 'Menunggu keputusan penyetuju', penting: true };
    case 'DIKEMBALIKAN': return { teks: `Dikembalikan ke pemohon${catatan ? `: ${catatan}` : ''}`, penting: true };
    case 'DITOLAK': return { teks: catatan ? `Ditolak: ${catatan}` : 'Tidak ada', penting: false };
    case 'DIBATALKAN':
    case 'TUTUP': return { teks: 'Tidak ada', penting: false };
  }
  if (m?.ditunda) return { teks: `Ditunda${m.ditunda_alasan ? `: ${m.ditunda_alasan}` : ''}`, penting: true };
  if (!l) return { teks: 'Lengkapi lalu terbitkan', penting: true };
  if (l.status === 'BUKA' && (l.diterima ?? 0) >= (l.jumlah ?? 1)) return { teks: 'Sudah terpenuhi. Tutup lowongan kalau tidak mencari lagi.', penting: true };
  const belum = daftarBelumDiisi(l);
  if (belum.length > 0) return { teks: `Belum diisi: ${belum.join(', ')}`, penting: true };
  return l.status === 'DRAF' ? { teks: 'Siap diterbitkan', penting: true } : { teks: 'Tidak ada', penting: false };
}

const LABEL_SINGKAT: Record<string, string> = { DISETUJUI: 'Disetujui', DRAF: 'Draf', BUKA: 'Terbit', TUTUP: 'Ditutup' };

export function StatusPengajuan({ p }: { p: Pengajuan }) {
  const status = statusnya(p);
  return (
    <Badge variant="netral" className={TINT_STATUS_REKRUTMEN[status] ?? 'bg-steel-light text-ink'}>
      <IkonStatusRekrutmen status={status} />
      {LABEL_SINGKAT[status] ?? labelStatusRekrutmen(status)}
    </Badge>
  );
}

/** Days since approval against the target; only while the position is being filled. */
export function JamProses({ p }: { p: Pengajuan }) {
  const lama = p.m?.lama;
  const g = golongan(p);
  if (!lama || p.m?.status !== 'DISETUJUI' || (g !== 'DRAF' && g !== 'TERBIT')) return null;
  return <p className={`text-xs ${lama.lewat && !lama.selesai ? 'font-medium text-coral-dark' : 'text-steel'}`}>{ringkasLama(lama)}</p>;
}

/** Still being processed in the Pipeline. */
export const lamaranAktif = (l: Lowongan) =>
  (l.hitung?.BARU ?? 0) + (l.hitung?.DISARING ?? 0) + (l.hitung?.INTERVIEW ?? 0) + (l.hitung?.DITAWARI ?? 0);

export const asalPelamar = (asal: string, n: number) =>
  `${n} orang lewat ${asal === 'langsung' ? 'link biasa' : labelAsalKarir(asal)}`;

export interface AksiPengajuan {
  sibuk: boolean;
  bolehSetuju: boolean;
  detail: (m: PermintaanTenaga) => void;
  lengkapi: (l: Lowongan) => void;
  ubah: (l: Lowongan) => void;
  duplikat: (l: Lowongan) => void;
  tutup: (l: Lowongan) => void;
  bagikan: (l: Lowongan) => void;
}

/** The one button a row leads with, if it has a next step. */
export function aksiUtama({ m, l }: Pengajuan, aksi: AksiPengajuan): { label: string; utama: boolean; jalan: () => void } | null {
  if (l) return l.status === 'DRAF' ? { label: 'Lengkapi', utama: true, jalan: () => aksi.lengkapi(l) } : null;
  if (!m) return null;
  const putus = m.status === 'MENUNGGU_HR' || (m.status === 'MENUNGGU_SETUJU' && aksi.bolehSetuju);
  return { label: putus ? 'Periksa' : 'Lihat', utama: putus, jalan: () => aksi.detail(m) };
}

/** Everything else, the same on the card and in the table. */
export function menuPengajuan({ m, l }: Pengajuan, aksi: AksiPengajuan, linkTampil = false): AksiMenu[] {
  if (!l) return [];
  const buka = l.status === 'BUKA';
  const url = l.url_publik;
  return [
    ...(m ? [{ id: 'detail', label: 'Lihat permintaan', aksi: () => aksi.detail(m) }] : []),
    ...(buka && url && !linkTampil ? [{ id: 'bagikan', label: 'Bagikan link', aksi: () => aksi.bagikan(l) }] : []),
    ...(buka && url ? [{ id: 'website', label: 'Lihat di website', aksi: () => void window.open(url, '_blank', 'noopener') }] : []),
    ...(buka ? [{ id: 'ubah', label: 'Ubah lowongan', aksi: () => aksi.ubah(l) }] : []),
    { id: 'duplikat', label: 'Duplikat jadi draf baru', aksi: () => { if (!aksi.sibuk) aksi.duplikat(l); } },
    ...(buka ? [{ id: 'tutup', label: 'Tutup lowongan', bahaya: true, aksi: () => aksi.tutup(l) }] : []),
  ];
}
