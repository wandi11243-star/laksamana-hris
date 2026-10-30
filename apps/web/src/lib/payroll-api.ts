// Payroll transport adapter: UI code calls payrollApi.get/post/del only.
// Today every route is served from the local store (simpan.ts); tomorrow the
// GUNAKAN_SERVER switch points the same calls at /hris/payroll/* with no UI
// change. Paths mirror the future REST shape: /struktur/:id, /runs,
// /runs/:bulan/kunci, /rapel, /antrean. Filters ride in the query string
// (GET /rapel?bulan=2026-12) — never in a GET body, which servers and stacks
// may drop — so the local router and the real backend read them identically.

import { klien } from './api';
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

// Flip to the real backend when it lands (Task: server owns idempotency then).
const GUNAKAN_SERVER =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_PAYROLL_SERVER === '1';

async function lewatServer<T>(metode: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  // GET/DELETE carry no body: filters travel in the query string (path), so
  // the server sees exactly what the local router sees.
  const url = `/hris/payroll${path}`;
  if (metode === 'GET') return klien.get<T>(url);
  if (metode === 'DELETE') return klien.del<T>(url);
  return klien.post<T>(url, (body ?? {}) as Record<string, unknown>);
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
    if (GUNAKAN_SERVER) return lewatServer<T>('GET', path);
    return ruteLokal<T>('GET', path);
  },
  async post<T>(path: string, body?: unknown): Promise<T> {
    if (GUNAKAN_SERVER) return lewatServer<T>('POST', path, body);
    return ruteLokal<T>('POST', path, body);
  },
  async del<T>(path: string): Promise<T> {
    if (GUNAKAN_SERVER) return lewatServer<T>('DELETE', path);
    return ruteLokal<T>('DELETE', path);
  },
};

// Fresh per-submit key for forms (retry reuses it; the store ledger dedupes).
export { kunciIdempotenBaru };
