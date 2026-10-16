import type { ArahKetukan, PunchResult } from '@laksamana/api';
import { klien } from './api';
import { ambilPosisi, type Posisi } from './lokasi';
import { jepret } from './wajah/Kamera';
import { assertDescriptor, embedDariPiksel, muatModel, type RgbImage } from './wajah/wajah';

function blobKeBase64(blob: Blob): Promise<string> {
  return new Promise((selesai, gagal) => {
    const baca = new FileReader();
    baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
    baca.onerror = () => gagal(new Error('Foto gagal dibaca.'));
    baca.readAsDataURL(blob);
  });
}

export interface DepAbsen {
  posisi: () => Promise<Posisi>;
  foto: (video: HTMLVideoElement) => Promise<{ base64: string; piksel: RgbImage }>;
  embed: (piksel: RgbImage) => Promise<number[]>;
  kirim: (body: Record<string, unknown>) => Promise<PunchResult>;
  model: () => string;
}

export const depAsli: DepAbsen = {
  posisi: ambilPosisi,
  foto: async (video) => {
    const { blob, piksel } = await jepret(video);
    return { base64: await blobKeBase64(blob), piksel };
  },
  embed: async (piksel) => {
    await muatModel();
    return embedDariPiksel(piksel);
  },
  kirim: (body) => klien.post<PunchResult>('/hris/punches', body),
  model: () => 'sface-2021dec-int8',
};

/** Full punch round-trip: GPS fix, live photo, on-device embedding, send. */
export async function kirimAbsen(
  video: HTMLVideoElement | null,
  arah: ArahKetukan,
  alasan: string,
  dep: DepAbsen = depAsli,
): Promise<PunchResult> {
  if (!video) throw new Error('Kamera belum siap. Tunggu pratinjau tampil.');
  if (!navigator.onLine) throw new Error('Tidak ada koneksi. Absen hanya bisa dikirim saat online.');
  const pos = await dep.posisi();
  const { base64, piksel } = await dep.foto(video);
  const descriptor = await dep.embed(piksel);
  assertDescriptor(descriptor);
  return dep.kirim({
    arah,
    lat: pos.lat,
    lng: pos.lng,
    akurasi: pos.akurasi,
    descriptor,
    model: dep.model(),
    foto: base64,
    ...(alasan.trim() === '' ? {} : { alasan: alasan.trim() }),
  });
}
