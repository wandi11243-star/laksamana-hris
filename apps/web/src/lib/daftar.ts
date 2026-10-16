import { klien } from './api';
import { jepret } from './wajah/Kamera';
import { assertDescriptor, embedDariPiksel, muatModel, type RgbImage } from './wajah/wajah';

export interface WajahSiap {
  descriptor: number[];
  model: string;
  foto: string;
}

export interface DepDaftar {
  foto: (video: HTMLVideoElement) => Promise<{ base64: string; piksel: RgbImage }>;
  embed: (piksel: RgbImage) => Promise<number[]>;
  kirim: (body: Record<string, unknown>) => Promise<unknown>;
  model: () => string;
}

export const depDaftarAsli: DepDaftar = {
  foto: async (video) => {
    const { blob, piksel } = await jepret(video);
    const base64: string = await new Promise((selesai, gagal) => {
      const baca = new FileReader();
      baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
      baca.onerror = () => gagal(new Error('Foto gagal dibaca.'));
      baca.readAsDataURL(blob);
    });
    return { base64, piksel };
  },
  embed: async (piksel) => {
    await muatModel();
    return embedDariPiksel(piksel);
  },
  kirim: (body) => klien.post('/hris/faces/me', body),
  model: () => 'sface-2021dec-int8',
};

/** Face enrolment round-trip: live photo, embedding, send with consent. */
export async function daftarWajah(
  video: HTMLVideoElement | null,
  setuju: boolean,
  dep: DepDaftar = depDaftarAsli,
): Promise<WajahSiap> {
  if (!setuju) throw new Error('Centang persetujuan dulu.');
  if (!video) throw new Error('Kamera belum siap. Tunggu pratinjau tampil.');
  if (!navigator.onLine) throw new Error('Tidak ada koneksi. Daftar wajah hanya bisa saat online.');
  const { base64, piksel } = await dep.foto(video);
  const descriptor = await dep.embed(piksel);
  assertDescriptor(descriptor);
  const body = { descriptor, model: dep.model(), foto: base64, consent: true };
  await dep.kirim(body);
  return body;
}
