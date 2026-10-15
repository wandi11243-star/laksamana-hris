// Shared HRIS status/reason labels (Indonesian UI, English comments).
// Single source for the console pages (antrean, pengajuan) so the smoke
// test below pins the wording.

export const LABEL_ALASAN: Record<string, string> = {
  LUAR_AREA: 'Luar area',
  TANPA_SHIFT: 'Tanpa shift',
  HARI_LIBUR: 'Hari libur',
  LUAR_SHIFT: 'Luar jam shift',
  WAJAH: 'Kecocokan wajah rendah',
  WAJAH_KOSONG: 'Wajah belum terdaftar',
};

export const LABEL_STATUS_PENGAJUAN: Record<string, string> = {
  MENUNGGU: 'Menunggu Kepala Divisi',
  MENUNGGU_HRD: 'Menunggu HRD',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  DIBATALKAN: 'Dibatalkan',
};

export const STATUS_TIKET = ['Diminta', 'Diproses', 'Review', 'Selesai'] as const;

export function labelAlasan(kode: string): string {
  return LABEL_ALASAN[kode] ?? kode;
}
