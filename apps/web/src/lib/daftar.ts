import type { FaceTambahResult } from '@laksamana/api';
import { klien } from './api';
import { jepret } from './wajah/Kamera';
import { arahDariPiksel, type ArahPose } from './wajah/arah';
import { assertDescriptor, embedDariPiksel, muatModel, type RgbImage } from './wajah/wajah';

export interface FotoPose {
  descriptor: number[];
  base64: string;
}

export interface WajahSiap {
  descriptors: number[][];
  descriptor: number[];
  model: string;
  foto: string;
  consent: boolean;
}

// Guided poses in order: straight, slightly left, slightly right. The
// server keeps the whole set and scores the smallest distance (W2).
export const POSE_DAFTAR: Array<{ pose: ArahPose; judul: string; arahan: string; salahArah: string }> = [
  {
    pose: 'lurus',
    judul: 'Foto 1 dari 3',
    arahan: 'Hadap lurus ke kamera.',
    salahArah: 'Belum lurus. Hadap tepat ke kamera lalu ambil ulang.',
  },
  {
    pose: 'kiri',
    judul: 'Foto 2 dari 3',
    arahan: 'Toleh sedikit ke kiri.',
    salahArah: 'Belum menoleh kiri. Toleh sedikit ke kiri lalu ambil ulang.',
  },
  {
    pose: 'kanan',
    judul: 'Foto 3 dari 3',
    arahan: 'Toleh sedikit ke kanan.',
    salahArah: 'Belum menoleh kanan. Toleh sedikit ke kanan lalu ambil ulang.',
  },
];

export interface DepDaftar {
  foto: (video: HTMLVideoElement) => Promise<{ base64: string; piksel: RgbImage }>;
  embed: (piksel: RgbImage) => Promise<number[]>;
  arah: (piksel: RgbImage) => Promise<ArahPose>;
  kirim: (body: Record<string, unknown>) => Promise<unknown>;
  tambah: (body: Record<string, unknown>) => Promise<FaceTambahResult>;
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
  arah: arahDariPiksel,
  kirim: (body) => klien.post('/hris/faces/me', body),
  tambah: (body) => klien.post<FaceTambahResult>('/hris/faces/me/tambah', body),
  model: () => 'sface-2021dec-int8',
};

/** Capture one guided pose: live photo, embedding, direction check. */
export async function fotoSatuPose(
  video: HTMLVideoElement | null,
  pose: ArahPose,
  dep: DepDaftar = depDaftarAsli,
): Promise<FotoPose> {
  if (!video) throw new Error('Kamera belum siap. Tunggu pratinjau tampil.');
  if (!navigator.onLine) throw new Error('Tidak ada koneksi. Daftar wajah hanya bisa saat online.');
  const { base64, piksel } = await dep.foto(video);
  const [descriptor, terbaca] = await Promise.all([dep.embed(piksel), dep.arah(piksel)]);
  assertDescriptor(descriptor);
  if (terbaca !== pose) {
    throw new Error(POSE_DAFTAR.find((p) => p.pose === pose)?.salahArah ?? 'Arah wajah belum tepat. Ambil ulang.');
  }
  return { descriptor, base64 };
}

/**
 * Send the three guided descriptors. The straight descriptor and photo
 * ride along so an old server without multi-face support still enrols.
 */
export async function kirimPendaftaran(
  foto: [FotoPose, FotoPose, FotoPose],
  setuju: boolean,
  dep: DepDaftar = depDaftarAsli,
): Promise<WajahSiap> {
  if (!setuju) throw new Error('Centang persetujuan dulu.');
  const descriptors = foto.map((f) => f.descriptor);
  const pertama = foto[0];
  if (!pertama) throw new Error('Foto lurus belum diambil.');
  const body: WajahSiap = {
    descriptors,
    descriptor: pertama.descriptor,
    model: dep.model(),
    foto: pertama.base64,
    consent: true,
  };
  await dep.kirim({ ...body });
  return body;
}

/** Self-service completion (W3): one straight probe against the stored set. */
export async function lengkapiWajah(
  video: HTMLVideoElement | null,
  dep: DepDaftar = depDaftarAsli,
): Promise<FaceTambahResult> {
  const lurus = await fotoSatuPose(video, 'lurus', dep);
  return dep.tambah({ descriptor: lurus.descriptor, model: dep.model() });
}
