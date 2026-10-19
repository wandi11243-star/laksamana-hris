import type { ArahKetukan, FaceCekResult, PunchResult } from '@laksamana/api';
import { ApiError } from '@laksamana/api';
import { assertDescriptor, FACE_MODEL } from '@laksamana/wajah';
import { klien } from './api';
import { FixBasiError, ambilPosisi, fixBasi, type PosisiFix } from './lokasi';
import { jepret } from './wajah/Kamera';
import { GalatSidik, mintaSidik, type HasilSidik } from './sidik';
import type { RgbImage } from './wajah/wajah';

function blobKeBase64(blob: Blob): Promise<string> {
  return new Promise((selesai, gagal) => {
    const baca = new FileReader();
    baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
    baca.onerror = () => gagal(new Error('Foto gagal dibaca.'));
    baca.readAsDataURL(blob);
  });
}

/** Shown when the face service is unreachable (S7): punch continues with a mandatory note. */
export const PESAN_LAYANAN_MATI =
  'Pengenal wajah sedang tidak bisa dihubungi. Absen tetap bisa diajukan dengan alasan.';

/** One punch payload: built once from the step-1 fix, resendable as-is. */
export interface PayloadAbsen {
  arah: ArahKetukan;
  lat: number;
  lng: number;
  akurasi: number;
  /** Empty when the face service was unreachable (S7): sent without descriptor. */
  descriptor: number[];
  model: string;
  foto: string;
  buktiWajah?: string;
  /** True when descriptor is empty because of S7: the note becomes mandatory. */
  tanpaWajah?: boolean;
  alasan?: string;
  /** Step-1 capture time (Date.now() ms); resends refuse a stale fix. */
  diambilPada: number;
}

export interface DepAbsen {
  posisi: () => Promise<PosisiFix>;
  foto: (video: HTMLVideoElement) => Promise<{ base64: string; piksel: RgbImage }>;
  sidik: (foto: string) => Promise<HasilSidik>;
  cek: (body: { descriptor: number[]; model: string; buktiWajah?: string }) => Promise<FaceCekResult>;
  kirim: (body: Record<string, unknown>) => Promise<PunchResult>;
  model: () => string;
}

export const depAsli: DepAbsen = {
  posisi: ambilPosisi,
  foto: async (video) => {
    const { blob, piksel } = await jepret(video);
    return { base64: await blobKeBase64(blob), piksel };
  },
  sidik: (foto) => mintaSidik(foto, FACE_MODEL),
  cek: (body) => klien.post<FaceCekResult>('/hris/faces/me/cek', body),
  kirim: (body) => klien.post<PunchResult>('/hris/punches', body),
  model: () => FACE_MODEL,
};

/**
 * Build the punch payload from a live photo plus the step-1 fix (A14).
 * The fix must be at most 60 s old; older fixes throw FixBasiError so the
 * screen returns to step 1 instead of silently taking a second GPS reading.
 * The descriptor comes from the face service computed over the same JPEG
 * that rides along as `foto`; when the service is unreachable (S7) the
 * payload carries no descriptor and the screen must require a note.
 */
export async function siapkanPayload(
  video: HTMLVideoElement | null,
  arah: ArahKetukan,
  alasan: string,
  fix: PosisiFix,
  dep: DepAbsen = depAsli,
): Promise<PayloadAbsen> {
  if (!video) throw new Error('Kamera belum siap. Tunggu pratinjau tampil.');
  if (!navigator.onLine) throw new Error('Tidak ada koneksi. Absen hanya bisa dikirim saat online.');
  if (fixBasi(fix)) throw new FixBasiError();
  const { base64 } = await dep.foto(video);
  const rinci = alasan.trim();
  const dasar = {
    arah,
    lat: fix.lat,
    lng: fix.lng,
    akurasi: fix.akurasi,
    model: dep.model(),
    foto: base64,
    diambilPada: fix.diambilPada,
    ...(rinci === '' ? {} : { alasan: rinci }),
  };
  try {
    const hasil = await dep.sidik(base64);
    assertDescriptor(hasil.descriptor);
    return { ...dasar, descriptor: hasil.descriptor, buktiWajah: hasil.buktiWajah };
  } catch (e) {
    if (e instanceof GalatSidik && e.jenis === 'layanan_mati') {
      return { ...dasar, descriptor: [], tanpaWajah: true };
    }
    throw e;
  }
}

/**
 * Pre-send face check (A19). Returns null on a 404 so the punch still goes
 * through against an old API without the endpoint, and on an empty
 * descriptor (S7, nothing to check). 429 (terlalu_sering) and other
 * failures propagate to the caller.
 */
export async function cekWajah(
  descriptor: number[],
  model: string,
  buktiWajah: string | undefined,
  dep: DepAbsen = depAsli,
): Promise<FaceCekResult | null> {
  if (descriptor.length === 0) return null;
  try {
    return await dep.cek({ descriptor, model, ...(buktiWajah === undefined ? {} : { buktiWajah }) });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Send an already-built payload; safe to call again with a note added. */
export async function kirimPayload(
  payload: PayloadAbsen,
  dep: DepAbsen = depAsli,
): Promise<PunchResult> {
  if (!navigator.onLine) throw new Error('Tidak ada koneksi. Absen hanya bisa dikirim saat online.');
  if (fixBasi(payload)) throw new FixBasiError();
  // diambilPada stays on device; the server never sees it.
  const body: Record<string, unknown> = {
    arah: payload.arah,
    lat: payload.lat,
    lng: payload.lng,
    akurasi: payload.akurasi,
    foto: payload.foto,
  };
  if (payload.descriptor.length > 0) {
    body.descriptor = payload.descriptor;
    body.model = payload.model;
    if (payload.buktiWajah !== undefined) body.buktiWajah = payload.buktiWajah;
  }
  if (payload.alasan !== undefined) body.alasan = payload.alasan;
  return dep.kirim(body);
}

/**
 * Full punch round-trip: GPS fix, live photo, server embedding, send.
 * Kept for callers without a step-1 fix; the Absen screen uses the
 * fix-first siapkanPayload + kirimPayload pair instead.
 */
export async function kirimAbsen(
  video: HTMLVideoElement | null,
  arah: ArahKetukan,
  alasan: string,
  dep: DepAbsen = depAsli,
): Promise<PunchResult> {
  if (!video) throw new Error('Kamera belum siap. Tunggu pratinjau tampil.');
  if (!navigator.onLine) throw new Error('Tidak ada koneksi. Absen hanya bisa dikirim saat online.');
  const fix = await dep.posisi();
  const payload = await siapkanPayload(video, arah, alasan, fix, dep);
  return kirimPayload(payload, dep);
}
