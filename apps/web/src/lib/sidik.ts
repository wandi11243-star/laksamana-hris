import type { ArahPose } from '@laksamana/wajah';
import { faceBaseUrl } from './konfig';

// Client for the face service (S2): the HP sends the same JPEG it uploads
// to the API and gets back the descriptor + pose + signed proof. One
// origin in production (/face/* via Traefik); VITE_FACE_BASE_URL overrides
// it for local dev (vite proxies /face to the local service).

export type JenisGalatSidik = 'layanan_mati' | 'wajah' | 'sibuk' | 'terlalu_sering';

export class GalatSidik extends Error {
  readonly jenis: JenisGalatSidik;
  readonly kode: string;

  constructor(jenis: JenisGalatSidik, kode: string, pesan: string) {
    super(pesan);
    this.name = 'GalatSidik';
    this.jenis = jenis;
    this.kode = kode;
  }
}

export interface HasilSidik {
  descriptor: number[];
  arah: ArahPose;
  buktiWajah: string;
}

// Generous: lossy mobile paths can take well over 15 s even for a small photo.
const BATAS_MS = 30_000;

type Ambil = (url: string, init?: RequestInit) => Promise<Response>;

// Pauses before retrying a busy service (503) or a shared-IP limit (429):
// a shift-start burst clears in seconds, so the crew does not tap again.
const JEDA_ULANG = [1_500, 3_000];

/** POST {foto, model} to the face service; retries busy answers, typed errors. */
export async function mintaSidik(
  foto: string,
  model: string,
  ambil: Ambil = fetch,
  batasMs = BATAS_MS,
  dasar = faceBaseUrl(),
  jedaUlang: readonly number[] = JEDA_ULANG,
): Promise<HasilSidik> {
  for (let i = 0; ; i++) {
    try {
      return await mintaSidikSekali(foto, model, ambil, batasMs, dasar);
    } catch (e) {
      const jeda = jedaUlang[i];
      const ramai = e instanceof GalatSidik && (e.jenis === 'sibuk' || e.jenis === 'terlalu_sering');
      if (!ramai || jeda === undefined) throw e;
      await new Promise((lanjut) => window.setTimeout(lanjut, jeda));
    }
  }
}

/** One POST {foto, model} to the face service; typed errors, 30 s timeout. */
async function mintaSidikSekali(
  foto: string,
  model: string,
  ambil: Ambil = fetch,
  batasMs = BATAS_MS,
  dasar = faceBaseUrl(),
): Promise<HasilSidik> {
  const kontrol = new AbortController();
  const timer = window.setTimeout(() => kontrol.abort(), batasMs);
  try {
    let res: Response;
    try {
      res = await ambil(`${dasar}/sidik`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ foto, model }),
        signal: kontrol.signal,
      });
    } catch {
      throw new GalatSidik('layanan_mati', 'layanan_mati', 'Pengenal wajah tidak bisa dihubungi. Periksa koneksi lalu coba lagi.');
    }
    let badan: { descriptor?: unknown; arah?: unknown; buktiWajah?: unknown; error?: { code?: unknown; message?: unknown } };
    try {
      badan = (await res.json()) as typeof badan;
    } catch {
      throw new GalatSidik('layanan_mati', 'layanan_mati', 'Jawaban pengenal wajah tidak dikenal. Coba lagi.');
    }
    if (!res.ok) {
      const kode = typeof badan.error?.code === 'string' ? badan.error.code : 'wajah';
      const pesan = typeof badan.error?.message === 'string' ? badan.error.message : 'Pengenal wajah gagal memproses foto.';
      if (res.status === 503 || kode === 'sibuk') throw new GalatSidik('sibuk', 'sibuk', pesan);
      if (res.status === 429 || kode === 'terlalu_sering') {
        throw new GalatSidik('terlalu_sering', 'terlalu_sering', pesan);
      }
      throw new GalatSidik('wajah', kode, pesan);
    }
    if (!Array.isArray(badan.descriptor) || typeof badan.buktiWajah !== 'string') {
      throw new GalatSidik('layanan_mati', 'layanan_mati', 'Jawaban pengenal wajah tidak dikenal. Coba lagi.');
    }
    const arah = badan.arah === 'kiri' || badan.arah === 'kanan' ? badan.arah : 'lurus';
    return { descriptor: badan.descriptor as number[], arah, buktiWajah: badan.buktiWajah };
  } finally {
    window.clearTimeout(timer);
  }
}
