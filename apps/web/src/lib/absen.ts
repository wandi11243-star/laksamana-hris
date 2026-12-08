import type { ArahKetukan, FaceCekResult, PunchItem, PunchResult, SisaKemarin, TodayResponse } from '@laksamana/api';
import { ApiError } from '@laksamana/api';
import { assertDescriptor, FACE_MODEL } from '@laksamana/wajah';
import { klien } from './api';
import { FixBasiError, ambilPosisi, fixBasi, type PosisiFix } from './lokasi';
import { jepret } from './wajah/Kamera';
import { formatHari } from '../halaman/jadwal';
import { GalatSidik, mintaSidik, type HasilSidik } from './sidik';
import type { RgbImage } from './wajah/wajah';

// ---------------------------------------------------------------- blocks (J4)
//
// A SPLIT shift has two blocks and the crew leaves in between. The server
// names the active block; these helpers keep the phone's own read of the day
// (which block to punch, which block a punch belongs to) from drifting away
// from that contract.

export interface JamBlok {
  mulai: string;
  selesai: string;
}

/** The shift's full hours for a plain shift, or the block's own hours. */
export function jamBlok(shift: TodayResponse['shift'], blok: number): JamBlok | null {
  if (shift === false || shift === null) return null;
  const daftar = shift.blok ?? [];
  if (daftar.length < 2) return { mulai: shift.mulai, selesai: shift.selesai };
  const b = daftar[Math.min(Math.max(blok, 1), daftar.length) - 1];
  return b == null ? null : { mulai: b.mulai, selesai: b.selesai };
}

export interface PasanganBlok {
  masuk: PunchItem | null;
  pulang: PunchItem | null;
}

function ketukanBlok(ketukan: PunchItem[], blok: number): PunchItem[] {
  return ketukan.filter((k) => (k.blok ?? 1) === blok && k.status !== 'DITOLAK');
}

/** Latest MASUK and PULANG of one block; DITOLAK rows never count (P2). */
export function pasanganBlok(ketukan: PunchItem[], blok: number): PasanganBlok {
  const daftar = ketukanBlok(ketukan, blok);
  const ambil = (arah: ArahKetukan): PunchItem | null =>
    daftar.filter((k) => k.arah === arah).sort((a, b) => b.waktu - a.waktu)[0] ?? null;
  return { masuk: ambil('MASUK'), pulang: ambil('PULANG') };
}

/**
 * The block to act on now. The server's active block wins while it is open
 * or untouched; once its PULANG lands, the screen moves to the next block so
 * the crew clocks in again instead of treating the day as finished.
 */
export function blokKerja(
  shift: TodayResponse['shift'],
  blokAktif: number,
  ketukan: PunchItem[],
): { blok: number; selesai: boolean } {
  const jumlah = shift === false || shift === null ? 0 : (shift.blok?.length ?? 0);
  if (jumlah < 2) return { blok: 1, selesai: false };
  let blok = Math.min(Math.max(blokAktif, 1), jumlah);
  while (blok < jumlah) {
    const p = pasanganBlok(ketukan, blok);
    if (p.masuk == null || p.pulang == null) return { blok, selesai: false };
    blok += 1;
  }
  const akhir = pasanganBlok(ketukan, jumlah);
  return { blok: jumlah, selesai: akhir.masuk != null && akhir.pulang != null };
}

/**
 * True when a later block already has its MASUK while this block never got
 * its PULANG: the server flags the same case as info.pulang_terlewat.
 */
export function pulangTerlewat(ketukan: PunchItem[], blok: number): boolean {
  const ini = ketukanBlok(ketukan, blok);
  if (ini.some((k) => k.arah === 'MASUK') && !ini.some((k) => k.arah === 'PULANG')) {
    return ketukan.some((k) => k.status !== 'DITOLAK' && (k.blok ?? 1) > blok && k.arah === 'MASUK');
  }
  return false;
}

function blobKeBase64(blob: Blob): Promise<string> {
  return new Promise((selesai, gagal) => {
    const baca = new FileReader();
    baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
    baca.onerror = () => gagal(new Error('Foto gagal dibaca.'));
    baca.readAsDataURL(blob);
  });
}

/** Shown when the face service is unreachable (S7): punch continues with a mandatory note. */
// ---------------------------------------------------------------- clock-out goal
//
// Same rule as the server (PunchRules::tujuanPulang): with a schedule
// snapshot (roster cell, or the fixed shift of nonshift staff) the goal is
// the shift's end, so arriving early never moves it; without one it is
// MASUK + target duration.

function jamKeMenit(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
}

/** Epoch ms of the clock-out goal for one MASUK, or null without a target. */
export function msBolehPulang(masuk: PunchItem, t: Pick<TodayResponse, 'targetAsal' | 'targetMenit'>): number | null {
  if (t.targetAsal === 'ROSTER' || t.targetAsal === 'SHIFT_BAWAAN') {
    const mulai = jamKeMenit(masuk.shift_mulai);
    const selesai = jamKeMenit(masuk.shift_selesai);
    const tengahMalam = Date.parse(`${masuk.tanggal_kerja}T00:00:00+07:00`);
    if (mulai >= 0 && selesai >= 0 && mulai !== selesai && Number.isFinite(tengahMalam)) {
      return tengahMalam + (selesai <= mulai ? selesai + 1440 : selesai) * 60000;
    }
  }
  return t.targetMenit != null ? masuk.waktu + t.targetMenit * 60000 : null;
}

function formatDurasi(totalMenit: number): string {
  const h = Math.floor(totalMenit / 60);
  const m = Math.round(totalMenit % 60);
  return m === 0 ? `${h} jam` : `${h} jam ${m} mnt`;
}

/** Why the goal is what it is, for the "Boleh pulang HH:MM" line. */
export function keteranganPulang(t: Pick<TodayResponse, 'targetAsal' | 'targetMenit'>): string {
  if (t.targetAsal === 'ROSTER' || t.targetAsal === 'SHIFT_BAWAAN') return 'jam selesai shift';
  if (t.targetMenit == null) return '';
  const durasi = formatDurasi(t.targetMenit);
  return t.targetAsal === 'PER_ORANG' ? `${durasi} sejak absen masuk, durasi khusus` : `${durasi} sejak absen masuk`;
}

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
  /** The face service read the photo as not a live face (photo/screen). */
  wajahPalsu?: boolean;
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
    if (e instanceof GalatSidik && e.kode === 'wajah_palsu') {
      // No proof without liveness: the punch can still go to HR with a note.
      return { ...dasar, descriptor: [], tanpaWajah: true, wajahPalsu: true };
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

// ------------------------------------------------- forgotten clock-out lock

/** "Sab, 14 Nov" for the open work date. */
export function teksHariSisa(sisa: SisaKemarin): string {
  return formatHari(sisa.tanggal_kerja);
}

/**
 * Where the crew closes the open date. A shift still running pairs a normal
 * PULANG; otherwise the real clock-out time goes through Koreksi absen.
 */
export function tautanTutup(sisa: SisaKemarin): string {
  if (!sisa.perlu_koreksi) return '/absen?arah=pulang';
  const q = new URLSearchParams({ tanggal: sisa.tanggal_kerja, arah: 'PULANG', blok: String(sisa.blok) });
  return `/pengajuan/koreksi?${q.toString()}`;
}
