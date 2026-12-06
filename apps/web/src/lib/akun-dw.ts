import type { DwAkunSiap, DwAkunStatus, DwJadwalSaya, DwJadwalSayaBaris, TodayResponse } from '@laksamana/api';
import { klien } from './api';
import { tautanWa } from './dw';
import { useQueryAman } from './query-aman';

// HRIS logins for Pekerja Harian (#427 phase 1). The server decides who may
// manage them (the DW module's HRD rule) and never repeats a PIN: it is in the
// answer of the call that sets it, nowhere else.

export const ALAMAT_HRIS = 'https://hris.laksamanamuda.id';

export const kunciAkunDw = (dwId: string) => ['kelola-dw-akun', dwId];
export const KUNCI_JADWAL_SAYA = ['dw-jadwal-saya'];

/** Login state of one DW for the HRD card; stays idle until `aktif`. */
export function useAkunDw(dwId: string, aktif: boolean) {
  return useQueryAman<DwAkunStatus>(kunciAkunDw(dwId), () => klien.get<DwAkunStatus>(`/hris/dw/${encodeURIComponent(dwId)}/akun`), {
    enabled: aktif && dwId !== '',
    staleTime: 30_000,
  });
}

/** Create the login, or reset its PIN when it exists. */
export function siapkanAkunDw(dwId: string): Promise<DwAkunSiap> {
  return klien.post<DwAkunSiap>(`/hris/dw/${encodeURIComponent(dwId)}/akun`, {});
}

/** WhatsApp text that carries the login and PIN to a DW. */
export function pesanWaAkunDw(nama: string, login: string, pin: string): string {
  return `Halo ${nama}, akun HRIS kamu sudah siap. Login: ${login}, PIN: ${pin}. Buka ${ALAMAT_HRIS} lalu masuk dengan data itu. Jangan bagikan PIN ke siapa pun.`;
}

/** wa.me link with the text filled in; '' when the DW has no usable number. */
export function tautanWaAkunDw(hp: string | undefined, nama: string, login: string, pin: string): string {
  const dasar = tautanWa(hp);
  return dasar === '' ? '' : `${dasar}?text=${encodeURIComponent(pesanWaAkunDw(nama, login, pin))}`;
}

export function labelAkunDw(status: string): string {
  if (status === 'AKTIF') return 'Akun aktif';
  if (status === 'NONAKTIF') return 'Akun nonaktif';
  return 'Belum ada akun';
}

export const adalahDw = (today: Pick<TodayResponse, 'jenis'> | undefined): boolean => today?.jenis === 'DW';

/** Routes a DW login may open; every other crew URL goes home. */
const RUTE_DW = ['/', '/absen', '/jadwal-saya', '/riwayat', '/upah-saya', '/profil', '/daftar-wajah', '/lengkapi-wajah'];
export function ruteBolehDw(path: string): boolean {
  const bersih = path.length > 1 ? path.replace(/\/+$/, '') : path;
  // The guide opens inside the DW shell (same page, mobile layout).
  return RUTE_DW.includes(bersih) || bersih === '/panduan' || bersih.startsWith('/panduan/');
}

export function useJadwalSaya(aktif: boolean) {
  return useQueryAman<DwJadwalSaya>(KUNCI_JADWAL_SAYA, () => klien.get<DwJadwalSaya>('/hris/me/dw-jadwal'), {
    enabled: aktif,
    staleTime: 60_000,
  });
}

export interface HariJadwal {
  tgl: string;
  baris: DwJadwalSayaBaris[];
}

/** Rows grouped by date, dates ascending, shifts of one day by start time. */
export function kelompokkanJadwal(rows: DwJadwalSayaBaris[]): HariJadwal[] {
  const peta = new Map<string, DwJadwalSayaBaris[]>();
  for (const r of rows) peta.set(r.tgl, [...(peta.get(r.tgl) ?? []), r]);
  return [...peta.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tgl, baris]) => ({ tgl, baris: [...baris].sort((a, b) => a.mulai.localeCompare(b.mulai)) }));
}
