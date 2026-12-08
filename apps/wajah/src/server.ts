import { createHash } from 'node:crypto';
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import type { ArahPose } from '@laksamana/wajah';
import { tandaTangani } from './bukti.js';
import { GalatFoto } from './kesalahan.js';

// POST /face/v1/sidik + GET /face/healthz on plain node:http (no framework):
// small surface, small dependencies. Photos are never stored and never
// logged; the log line carries only duration + result code.

export interface HasilSidikLayanan {
  descriptor: number[];
  arah: ArahPose;
}

export interface DepsAplikasi {
  /** Run the shared pipeline on decoded JPEG bytes (worker pool in prod). */
  sidik(jpeg: Buffer): Promise<HasilSidikLayanan>;
  secret: string;
  kid: string;
  modelId: string;
  rev: string;
  /** Concurrent inferences allowed; a request beyond this waits in line. */
  pekerja: number;
  /** Max requests waiting for a worker; beyond this, 503 at once. */
  batasAntre?: number;
  /** Max wait for a worker before 503 `sibuk`. */
  tungguMs?: number;
  /** Max JSON body bytes (S10: 2 MB). */
  batasBody?: number;
  /** Max sidik requests per IP per window (a whole office Wi-Fi shares one IP). */
  batasMenit?: number;
  jendelaMs?: number;
  catat?: (baris: { durasiMs: number; kode: string; status: number }) => void;
}

const BATAS_BODY = 2 * 1024 * 1024;
const BATAS_MENIT = 300;
const BATAS_ANTRE = 100;
const TUNGGU_MS = 15_000;
const JENDELA_MS = 60_000;

interface GalatKode extends Error {
  status: number;
  code: string;
}

function galat(status: number, code: string, message: string): GalatKode {
  const e = new Error(message) as GalatKode;
  e.status = status;
  e.code = code;
  return e;
}

const GALAT = {
  tidakDikenal: () => galat(404, 'tidak_dikenal', 'Alamat tidak dikenal.'),
  fotoRusak: () => galat(422, 'foto_tidak_valid', 'Foto tidak bisa dibaca. Ambil ulang dengan kamera.'),
  modelAsing: () => galat(400, 'model_tidak_dikenal', 'Model wajah tidak dikenal.'),
  terlaluBesar: () => galat(413, 'terlalu_besar', 'Foto terlalu besar. Maksimal 2 MB.'),
  sibuk: () => galat(503, 'sibuk', 'Pengenal wajah sedang ramai. Coba lagi sebentar.'),
  sering: () => galat(429, 'terlalu_sering', 'Terlalu sering. Tunggu sebentar lalu coba lagi.'),
  server: () => galat(500, 'galat_server', 'Gagal memproses foto. Coba lagi.'),
};

function ipSumber(req: IncomingMessage): string {
  const terus = req.headers['x-forwarded-for'];
  const pertama = Array.isArray(terus) ? terus[0] : terus?.split(',')[0];
  return (pertama ?? req.socket.remoteAddress ?? 'tak-dikenal').trim();
}

function kirim(res: ServerResponse, status: number, badan: unknown): void {
  const json = JSON.stringify(badan);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(json) });
  res.end(json);
}

/** Read the body up to the byte cap; throws GALAT.terlaluBesar() past it. */
async function bacaBody(req: IncomingMessage, batas: number): Promise<string> {
  const panjang = Number(req.headers['content-length']);
  // Known-huge bodies are rejected without reading; unread bytes are left
  // on the socket and the connection closes after the 413 goes out.
  if (Number.isFinite(panjang) && panjang > batas) throw GALAT.terlaluBesar();
  const potong: Buffer[] = [];
  let ukuran = 0;
  for await (const p of req) {
    const b = p as Buffer;
    ukuran += b.length;
    if (ukuran > batas) throw GALAT.terlaluBesar();
    potong.push(b);
  }
  return Buffer.concat(potong).toString('utf8');
}

export function buatAplikasi(deps: DepsAplikasi): RequestListener {
  const batasBody = deps.batasBody ?? BATAS_BODY;
  const batasMenit = deps.batasMenit ?? BATAS_MENIT;
  const jendelaMs = deps.jendelaMs ?? JENDELA_MS;
  const catat = deps.catat ?? ((baris) => console.log(JSON.stringify(baris)));

  const batasAntre = deps.batasAntre ?? BATAS_ANTRE;
  const tungguMs = deps.tungguMs ?? TUNGGU_MS;

  // Worker slots with a short FIFO line: a burst (50 punches at shift
  // start) waits a few seconds instead of failing at once.
  let berjalan = 0;
  const antre: Array<() => void> = [];
  const ambilGiliran = (): Promise<void> => {
    if (berjalan < deps.pekerja) {
      berjalan += 1;
      return Promise.resolve();
    }
    if (antre.length >= batasAntre) return Promise.reject(GALAT.sibuk());
    return new Promise<void>((lanjut, tolak) => {
      const giliran = () => {
        clearTimeout(waktu);
        lanjut();
      };
      const waktu = setTimeout(() => {
        const i = antre.indexOf(giliran);
        if (i >= 0) antre.splice(i, 1);
        tolak(GALAT.sibuk());
      }, tungguMs);
      antre.push(giliran);
    });
  };
  // The freed slot passes straight to the next in line (berjalan unchanged).
  const lepasGiliran = (): void => {
    const berikut = antre.shift();
    if (berikut) berikut();
    else berjalan -= 1;
  };
  const hitungan = new Map<string, number[]>();

  const bolehLewat = (ip: string): boolean => {
    const kini = Date.now();
    const catatWaktu = (hitungan.get(ip) ?? []).filter((t) => kini - t < jendelaMs);
    if (catatWaktu.length >= batasMenit) {
      hitungan.set(ip, catatWaktu);
      return false;
    }
    catatWaktu.push(kini);
    hitungan.set(ip, catatWaktu);
    return true;
  };

  return (req, res) => {
    void (async () => {
      const mulai = Date.now();
      let kode = 'ok';
      let status = 200;
      try {
        const url = new URL(req.url ?? '/', 'http://wajah');
        if (req.method === 'GET' && url.pathname === '/face/healthz') {
          kirim(res, 200, { ok: true, model: deps.modelId, rev: deps.rev });
          return;
        }
        if (req.method !== 'POST' || url.pathname !== '/face/v1/sidik') {
          throw GALAT.tidakDikenal();
        }
        if (!bolehLewat(ipSumber(req))) throw GALAT.sering();
        let json: { foto?: unknown; model?: unknown };
        try {
          json = JSON.parse(await bacaBody(req, batasBody)) as { foto?: unknown; model?: unknown };
        } catch (e) {
          if (e instanceof Error && 'status' in e) throw e;
          throw GALAT.fotoRusak();
        }
        const model = typeof json.model === 'string' && json.model !== '' ? json.model : deps.modelId;
        if (model !== deps.modelId) throw GALAT.modelAsing();
        if (typeof json.foto !== 'string' || json.foto === '') throw GALAT.fotoRusak();
        let jpeg: Buffer;
        try {
          jpeg = Buffer.from(json.foto, 'base64');
        } catch {
          throw GALAT.fotoRusak();
        }
        if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg[2] !== 0xff) {
          throw GALAT.fotoRusak();
        }
        await ambilGiliran();
        try {
          const hasil = await deps.sidik(jpeg);
          const buktiWajah = tandaTangani(
            {
              v: 1,
              kid: deps.kid,
              model: deps.modelId,
              descriptor: hasil.descriptor,
              fotoSha256: createHash('sha256').update(jpeg).digest('hex'),
              iat: Math.floor(Date.now() / 1000),
            },
            deps.secret,
          );
          kirim(res, 200, { descriptor: hasil.descriptor, arah: hasil.arah, buktiWajah });
        } finally {
          lepasGiliran();
        }
      } catch (e) {
        if (e instanceof GalatFoto) {
          status = e.status;
          kode = e.kode;
          if (!res.headersSent) kirim(res, e.status, { error: { code: e.kode, message: e.message } });
        } else if (e instanceof Error && 'code' in e && 'status' in e) {
          const g = e as unknown as { status: number; code: string };
          status = g.status;
          kode = g.code;
          if (!res.headersSent) kirim(res, g.status, { error: { code: g.code, message: (e as Error).message } });
        } else {
          const pesan = e instanceof Error ? e.message : '';
          if (pesan === 'Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.') {
            status = 422;
            kode = 'tidak_ada_wajah';
            if (!res.headersSent) kirim(res, 422, { error: { code: kode, message: pesan } });
          } else if (pesan === 'Pastikan hanya satu wajah terlihat.') {
            status = 422;
            kode = 'banyak_wajah';
            if (!res.headersSent) kirim(res, 422, { error: { code: kode, message: pesan } });
          } else {
            status = 500;
            kode = 'galat_server';
            if (!res.headersSent) {
              const g = GALAT.server();
              kirim(res, g.status, { error: { code: g.code, message: g.message } });
            }
          }
        }
      } finally {
        catat({ durasiMs: Date.now() - mulai, kode, status });
      }
    })();
  };
}
