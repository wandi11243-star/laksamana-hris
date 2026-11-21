// Career-site helpers for HRIS screens (Rekrutmen Fase 4). Hand-written until
// `pnpm gen:api` covers the new routes; shapes follow the plan's sections C and D.
import type { ApiClient } from './client';
import type {
  BuatUndanganKarir,
  UndanganKarir,
  UndanganKarirBaru,
  Lowongan,
  RingkasKarir,
} from './types';

/** Visitor source markers HR can append to a vacancy link as `?dari=`. */
export const SUMBER_LINK_KARIR = [
  { kunci: 'wa', label: 'WhatsApp' },
  { kunci: 'ig', label: 'Instagram' },
  { kunci: 'fb', label: 'Facebook' },
  { kunci: 'lainnya', label: 'Lainnya' },
] as const;

export type SumberLinkKarir = (typeof SUMBER_LINK_KARIR)[number]['kunci'];

/** Human label for a stored `asal` marker; unknown markers show as typed. */
export function labelAsalKarir(asal: string): string {
  if (asal === 'langsung') return 'Langsung';
  return SUMBER_LINK_KARIR.find((s) => s.kunci === asal)?.label ?? asal;
}

/** Appends the `dari` marker to a public vacancy URL. */
export function linkDenganSumber(url: string, sumber: SumberLinkKarir): string {
  return `${url}${url.includes('?') ? '&' : '?'}dari=${sumber}`;
}

export function daftarUndanganKarir(
  klien: ApiClient,
  filter: { kandidat_id?: string; lamaran_id?: string },
) {
  const params = new URLSearchParams();
  if (filter.kandidat_id) params.set('kandidat_id', filter.kandidat_id);
  if (filter.lamaran_id) params.set('lamaran_id', filter.lamaran_id);
  return klien.get<UndanganKarir[]>(`/hris/karir/undangan?${params}`);
}

export function buatUndanganKarir(klien: ApiClient, body: BuatUndanganKarir) {
  return klien.post<UndanganKarirBaru>('/hris/karir/undangan', body);
}

export function cabutUndanganKarir(klien: ApiClient, id: string) {
  return klien.post<UndanganKarir>(`/hris/karir/undangan/${id}/cabut`, {});
}

export const LABEL_PENGALAMAN_KARIR: Record<string, string> = {
  BELUM: 'Belum pernah',
  KURANG_1: 'Kurang dari 1 tahun',
  SATU_TIGA: '1–3 tahun',
  LEBIH_3: 'Lebih dari 3 tahun',
};

export const LABEL_KESIAPAN_KARIR: Record<string, string> = {
  SEGERA: 'Segera',
  SEMINGGU: 'Dalam 1 minggu',
  DUA_MINGGU: 'Dalam 2 minggu',
  BULAN_DEPAN: 'Bulan depan',
};

export function labelPengalamanKarir(kode: string): string {
  return LABEL_PENGALAMAN_KARIR[kode] ?? kode;
}

export function labelKesiapanKarir(kode: string): string {
  return LABEL_KESIAPAN_KARIR[kode] ?? kode;
}

export function ringkasKarir(klien: ApiClient) {
  return klien.get<RingkasKarir>('/hris/karir/ringkas');
}

export function duplikatLowonganKarir(klien: ApiClient, id: string) {
  return klien.post<Lowongan>(`/hris/lowongan/${id}/duplikat`, {});
}
