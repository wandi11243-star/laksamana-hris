import { klien } from './api';
import { useQueryAman } from './query-aman';

export interface CatatManualBody {
  /** Fill an existing shift instead of creating one. */
  ajuan_id?: string;
  dw_id: string;
  tgl: string;
  divisi: string;
  posisi: string;
  mulai: string;
  selesai: string;
  jam_masuk: string;
  foto_masuk: string;
  jam_pulang?: string;
  foto_pulang?: string;
  alasan: string;
}

export interface RiwayatManualBaris {
  waktu: number;
  oleh: string;
  tgl: string;
  jam_masuk: string | null;
  jam_pulang: string | null;
  telat_menit: number;
  alasan: string;
  ketukan: string[];
}

export const kunciRiwayatManual = (dwId: string) => ['dw-absen-manual', dwId];

export function catatKehadiranManual(body: CatatManualBody): Promise<{ telat_menit: number; hadir: string }> {
  return klien.post<{ telat_menit: number; hadir: string }>('/hris/dw/absen-manual', body);
}

export function useRiwayatManual(dwId: string, aktif: boolean) {
  return useQueryAman<RiwayatManualBaris[]>(kunciRiwayatManual(dwId), () => klien.get<RiwayatManualBaris[]>(`/hris/dw/${encodeURIComponent(dwId)}/absen-manual`), {
    enabled: aktif && dwId !== '',
  });
}

/** Read an image, downscale it to at most 1280 px and return its JPEG as base64 (no data: prefix). */
export async function fotoKeBase64(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, gagal) => {
      const el = new Image();
      el.onload = () => ok(el);
      el.onerror = () => gagal(new Error('Foto tidak bisa dibaca. Pilih file gambar.'));
      el.src = url;
    });
    const skala = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const kanvas = document.createElement('canvas');
    kanvas.width = Math.max(1, Math.round(img.naturalWidth * skala));
    kanvas.height = Math.max(1, Math.round(img.naturalHeight * skala));
    const ctx = kanvas.getContext('2d');
    if (!ctx) throw new Error('Foto tidak bisa diproses di perangkat ini.');
    ctx.drawImage(img, 0, 0, kanvas.width, kanvas.height);
    return kanvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
  } finally {
    URL.revokeObjectURL(url);
  }
}
