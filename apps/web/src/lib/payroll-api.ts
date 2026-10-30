// Payroll transport adapter: UI code calls payrollApi.get/post/del only.
// The mode comes from the settings screen (PengaturanPayroll.sumberData,
// default 'lokal'): local mode runs the sync store below, server mode
// forwards to the HRIS API with the login Bearer token (hris_token).
//
// Local → server path map (server verbs in brackets when they differ):
//   GET  /pengaturan            → GET  /hris/payroll/pengaturan
//   POST /pengaturan            → PUT  /hris/payroll/pengaturan
//   GET  /struktur/saya         → GET  /hris/payroll/struktur/saya
//   GET  /struktur/:id          → GET  /hris/payroll/struktur?user_id=:id
//   POST /struktur/:id          → PUT  /hris/payroll/struktur/:id
//   POST /runs/:bulan/susun     → POST /hris/payroll/run/:bulan/susun
//   POST /runs/:bulan/setuju    → POST /hris/payroll/run/:bulan/setuju
//   POST /runs/:bulan/kunci     → POST /hris/payroll/run/:bulan/kunci
//   POST /runs/:bulan/rapel     → POST /hris/payroll/run/:bulan/rapel
//   GET  /runs/:bulan/bank      → GET  /hris/payroll/run/:bulan/bank
//   GET  /runs/:bulan/export    → GET  /hris/payroll/run/:bulan/export
//   GET  /slip?bulan=…          → GET  /hris/slip?bulan=…
//   GET  /laporan?bulan=…       → GET  /hris/payroll/laporan?bulan=…
//   /lembur… /klaim…            → /hris + same path (same verb)
// Local-only routes (/runs list, /runs/:bulan, /rapel total, /antrean,
// /audit) have no server counterpart yet and throw in server mode.

import { ApiError, pesanError } from '@laksamana/api';
import { klien } from './api';
import { getPengaturan } from './payroll-store/pengaturan';
import {
  ambilAuditPayroll,
  ambilRun,
  ambilStruktur,
  buatRun,
  daftarAntrean,
  daftarRapel,
  daftarRun,
  hapusAntrean,
  kunciIdempotenBaru,
  kunciRun,
  simpanStruktur,
  tambahAntrean,
  tambahRapel,
  totalRapel,
} from './payroll-store/simpan';
import type { StrukturGaji } from './payroll-store/tipe';

type MetodeServer = 'GET' | 'POST' | 'PUT' | 'DELETE';

interface TujuanServer {
  url: string;
  metode: MetodeServer;
}

const AKSI_RUN = new Set(['susun', 'setuju', 'kunci', 'rapel', 'bank', 'export']);

// Translate one local route to its server counterpart (see the map above).
// Throws for local-only routes so a missing mapping surfaces in dev instead
// of silently hitting a 404.
function petakanServer(metode: 'GET' | 'POST' | 'DELETE', path: string): TujuanServer {
  const [bersih, queryString] = path.split('?') as [string, string | undefined];
  const seg = bersih.split('/').filter((s) => s !== '');
  const query = queryString ? `?${queryString}` : '';

  if (seg[0] === 'pengaturan' && seg.length === 1) {
    if (metode === 'GET') return { url: '/hris/payroll/pengaturan', metode: 'GET' };
    if (metode === 'POST') return { url: '/hris/payroll/pengaturan', metode: 'PUT' };
  }
  if (seg[0] === 'struktur' && seg[1] === 'saya' && seg.length === 2 && metode === 'GET') {
    return { url: '/hris/payroll/struktur/saya', metode: 'GET' };
  }
  if (seg[0] === 'struktur' && seg[1] && seg.length === 2) {
    if (metode === 'GET') return { url: `/hris/payroll/struktur?user_id=${encodeURIComponent(seg[1])}`, metode: 'GET' };
    if (metode === 'POST') return { url: `/hris/payroll/struktur/${encodeURIComponent(seg[1])}`, metode: 'PUT' };
  }
  if (seg[0] === 'runs' && seg[1] && seg[2] && seg.length === 3 && AKSI_RUN.has(seg[2])) {
    const url = `/hris/payroll/run/${encodeURIComponent(seg[1])}/${seg[2]}${query}`;
    if (seg[2] === 'bank' || seg[2] === 'export') {
      if (metode === 'GET') return { url, metode: 'GET' };
    } else if (metode === 'POST') {
      return { url, metode: 'POST' };
    }
  }
  if (seg[0] === 'slip' && seg.length === 1 && metode === 'GET') {
    return { url: `/hris/slip${query}`, metode: 'GET' };
  }
  if (seg[0] === 'laporan' && seg.length === 1 && metode === 'GET') {
    return { url: `/hris/payroll/laporan${query}`, metode: 'GET' };
  }
  if ((seg[0] === 'lembur' || seg[0] === 'klaim') && (metode === 'GET' || metode === 'POST' || metode === 'DELETE')) {
    return { url: `/hris${bersih}${query}`, metode };
  }
  throw new Error(`Rute payroll ${metode} ${path} belum tersedia di mode server; pakai mode lokal.`);
}

async function lewatServer<T>(metode: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  // GET/DELETE carry no body: filters travel in the query string (path), so
  // the server sees exactly what the local router sees.
  const tujuan = petakanServer(metode, path);
  try {
    if (tujuan.metode === 'GET') return await klien.get<T>(tujuan.url);
    if (tujuan.metode === 'DELETE') return await klien.del<T>(tujuan.url);
    if (tujuan.metode === 'PUT') return await klien.put<T>(tujuan.url, (body ?? {}) as Record<string, unknown>);
    return await klien.post<T>(tujuan.url, (body ?? {}) as Record<string, unknown>);
  } catch (e) {
    // Forward 403/409/422 as Indonesian messages, keeping the ApiError shape
    // (code/status) so callers can still branch on sesiMati and friends.
    if (e instanceof ApiError) {
      e.message = pesanError(e.code, e.message);
      throw e;
    }
    throw e;
  }
}

// Minimal local router over the sync store. Unknown routes throw so a typo
// surfaces in dev instead of silently returning undefined.
function ruteLokal<T>(metode: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): T {
  const [bersih, queryString] = path.split('?') as [string, string | undefined];
  const seg = bersih.split('/').filter((s) => s !== '');
  const query = new URLSearchParams(queryString ?? '');
  const b = (body ?? {}) as Record<string, unknown>;

  if (seg[0] === 'struktur' && seg[1]) {
    if (metode === 'GET') return ambilStruktur(seg[1] as string) as T;
    simpanStruktur(seg[1] as string, b.struktur as StrukturGaji, {
      idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
    });
    return ambilStruktur(seg[1] as string) as T;
  }
  if (seg[0] === 'runs' && seg.length === 1) {
    if (metode === 'GET') return daftarRun() as T;
    return buatRun(String(b.bulan ?? ''), {
      idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
    }) as T;
  }
  if (seg[0] === 'runs' && seg[1] && seg[2] === 'kunci') {
    if (metode !== 'POST') throw new Error(`Metode ${metode} tidak didukung untuk ${path}.`);
    return kunciRun(seg[1] as string, String(b.disetujuiOleh ?? ''), {
      idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
    }) as T;
  }
  if (seg[0] === 'runs' && seg[1]) {
    if (metode !== 'GET') throw new Error(`Metode ${metode} tidak didukung untuk ${path}.`);
    return ambilRun(seg[1] as string) as T;
  }
  if (seg[0] === 'rapel') {
    if (metode === 'GET') {
      const bulan = query.get('bulan');
      return (bulan ? totalRapel(bulan) : daftarRapel()) as T;
    }
    return tambahRapel(String(b.bulanBerikut ?? ''), Number(b.selisih), {
      idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
    }) as T;
  }
  if (seg[0] === 'antrean' && seg.length === 1) {
    if (metode === 'GET') return daftarAntrean(query.get('bulan') ?? undefined) as T;
    return tambahAntrean(String(b.bulan ?? ''), String(b.jenis ?? ''), {
      idempotencyKey: typeof b.idempotencyKey === 'string' ? b.idempotencyKey : undefined,
    }) as T;
  }
  if (seg[0] === 'antrean' && seg[1]) {
    if (metode !== 'DELETE') throw new Error(`Metode ${metode} tidak didukung untuk ${path}.`);
    hapusAntrean(seg[1] as string);
    return undefined as T;
  }
  if (seg[0] === 'audit' && metode === 'GET') return ambilAuditPayroll() as T;
  throw new Error(`Rute payroll tidak dikenal: ${metode} ${path}.`);
}

export const payrollApi = {
  // GET takes no body: filters ride in the query string (GET /rapel?bulan=…).
  async get<T>(path: string): Promise<T> {
    if (pakaiServer()) return lewatServer<T>('GET', path);
    return ruteLokal<T>('GET', path);
  },
  async post<T>(path: string, body?: unknown): Promise<T> {
    if (pakaiServer()) return lewatServer<T>('POST', path, body);
    return ruteLokal<T>('POST', path, body);
  },
  async del<T>(path: string): Promise<T> {
    if (pakaiServer()) return lewatServer<T>('DELETE', path);
    return ruteLokal<T>('DELETE', path);
  },
};

// Server mode is opt-in per settings; a missing or corrupt value falls back
// to 'lokal' inside getPengaturan, so the app keeps working offline.
function pakaiServer(): boolean {
  return getPengaturan().sumberData === 'server';
}

// Fresh per-submit key for forms (retry reuses it; the store ledger dedupes).
export { kunciIdempotenBaru };
