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

import { ApiError, pesanError, type components } from '@laksamana/api';
import { klien } from './api';
import { getPengaturan } from './payroll-store/pengaturan';
import type { PengajuanKlaim } from './klaim/aturan';
import type { PengajuanLembur } from './lembur/aturan';
import type { SlipHitung } from './payroll/hitung';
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
export function pakaiServer(): boolean {
  return getPengaturan().sumberData === 'server';
}

// Fresh per-submit key for forms (retry reuses it; the store ledger dedupes).
export { kunciIdempotenBaru };

// ---------------------------------------------------------------------------
// Server response mapping: snake_case backend shapes (docs/api/hris.md:
// HrisLemburService/HrisKlaimService/HrisPayroll*Service shape) → local types.
// Every screen in server mode renders these mapped values and never recomputes
// payroll math client-side; kunci/run/slip/laporan read the frozen snapshot.
// Unknown shapes throw a plain Error (caught by StatusAsync/contoh UI);
// transport errors (403/409/422) keep their ApiError code via lewatServer so
// callers can still branch on sesiMati and show pesanError text.
// ---------------------------------------------------------------------------

type Skema = components['schemas'];

// Defensive readers: the server contract is snake_case JSON; a missing key
// degrades to a neutral zero instead of NaN (same localStorage-hardening
// style as the stores).
function angka(v: unknown, d = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : d;
}

function teks(v: unknown, d = ''): string {
  return typeof v === 'string' ? v : d;
}

function statusLembur(s: unknown): PengajuanLembur['status'] {
  switch (teks(s)) {
    case 'MENUNGGU_HR':
      return 'menunggu-hr';
    case 'DISETUJUI':
      return 'disetujui';
    case 'DITOLAK':
      return 'ditolak';
    default:
      return 'menunggu-kepala';
  }
}

function statusKlaim(s: unknown): PengajuanKlaim['status'] {
  switch (teks(s)) {
    case 'MENUNGGU_HR':
      return 'menunggu-hr';
    case 'DISETUJUI':
      return 'disetujui';
    case 'DITOLAK':
      return 'ditolak';
    default:
      return 'menunggu-kepala';
  }
}

// Ids that arrived from the backend in this tab session (every mapped
// POST response registers here). Kelola screens decide via server ONLY for
// these ids — local-store ids would 404 in production, so their buttons
// stay disabled in server mode.
const idServer = new Set<string>();

/** True when the id came from a server response in this session. */
export function idDariServer(id: string): boolean {
  return idServer.has(id);
}

// diajukan_at is documented as ms, but a seconds value would silently land
// in 1970 — anything below 1e12 is treated as seconds.
function waktuDiajukan(v: unknown): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return new Date().toISOString();
  return new Date(v < 1e12 ? v * 1000 : v).toISOString();
}

/** Map one HrisLembur row → local proposal (server carries no jabatan or red-date flags). */
export function petakanLembur(s: Skema['HrisLembur']): PengajuanLembur {
  const dibuat = waktuDiajukan(s.diajukan_at);
  const id = teks(s.id);
  if (id !== '') idServer.add(id);
  return {
    id,
    antreanId: '',
    tanggal: teks(s.tanggal),
    mulai: teks(s.mulai),
    selesai: teks(s.selesai),
    jam: angka(s.jam),
    alasan: teks(s.alasan),
    jabatan: '',
    oleh: teks(s.nama, teks(s.user_id)),
    status: statusLembur(s.status),
    tanggalMerah: false,
    merahDisetujui: false,
    dibuat,
    idempotencyKey: '',
    bulan: teks(s.bulan_run),
  };
}

/** Map one HrisKlaim row → local proposal (server carries no catatan). */
export function petakanKlaim(s: Skema['HrisKlaim']): PengajuanKlaim {
  const dibuat = waktuDiajukan(s.diajukan_at);
  const id = teks(s.id);
  if (id !== '') idServer.add(id);
  return {
    id,
    antreanId: '',
    kategori: teks(s.kategori).toLowerCase() as PengajuanKlaim['kategori'],
    nominal: angka(s.nominal),
    tanggal: teks(s.tanggal),
    strukNama: teks(s.struk_nama),
    catatan: '',
    oleh: teks(s.nama, teks(s.user_id)),
    status: statusKlaim(s.status),
    dibuat,
    idempotencyKey: '',
    bulan: teks(s.bulan_run),
  };
}

export interface StrukturServer {
  struktur: import('./payroll-store/tipe').StrukturGaji;
  bank: string;
  rekening: string;
  npwp: string;
  ptkp: string;
  probation: boolean;
}

interface BarisTunjangan {
  nama?: unknown;
  nominal?: unknown;
  kena_pajak?: unknown;
  kena_bpjs?: unknown;
}

// Server allowance rows are free-form (max 20); the local form has four
// fixed components. Match by name, fill remaining slots in canonical order.
const URUT_TUNJANGAN = ['tunjanganJabatan', 'tunjanganTransport', 'tunjanganMakan', 'tunjanganKehadiran'] as const;

function kunciTunjangan(nama: string): (typeof URUT_TUNJANGAN)[number] | null {
  const n = nama.toLowerCase();
  if (n.includes('jabatan')) return 'tunjanganJabatan';
  if (n.includes('transport')) return 'tunjanganTransport';
  if (n.includes('makan')) return 'tunjanganMakan';
  if (n.includes('kehadiran') || n.includes('hadir')) return 'tunjanganKehadiran';
  return null;
}

/** Map one HrisGajiStruktur row → local structure + bank/PTKP meta. */
export function petakanStruktur(s: Skema['HrisGajiStruktur']): StrukturServer {
  const mentah = Array.isArray(s.tunjangan) ? (s.tunjangan as unknown as BarisTunjangan[]) : [];
  const pakai = new Set<string>();
  const nilai: Record<(typeof URUT_TUNJANGAN)[number], { nilai: number; kenaPajak: boolean; kenaBpjs: boolean }> = {
    tunjanganJabatan: { nilai: 0, kenaPajak: true, kenaBpjs: true },
    tunjanganTransport: { nilai: 0, kenaPajak: true, kenaBpjs: true },
    tunjanganMakan: { nilai: 0, kenaPajak: true, kenaBpjs: true },
    tunjanganKehadiran: { nilai: 0, kenaPajak: true, kenaBpjs: true },
  };
  for (const b of mentah) {
    const nama = teks(b.nama);
    const isi = {
      nilai: Math.max(0, angka(b.nominal)),
      kenaPajak: b.kena_pajak === undefined ? true : b.kena_pajak === true,
      kenaBpjs: b.kena_bpjs === undefined ? true : b.kena_bpjs === true,
    };
    const kunci = kunciTunjangan(nama);
    if (kunci && !pakai.has(kunci)) {
      nilai[kunci] = isi;
      pakai.add(kunci);
      continue;
    }
    const kosong = URUT_TUNJANGAN.find((k) => !pakai.has(k));
    if (kosong) {
      nilai[kosong] = isi;
      pakai.add(kosong);
    }
  }
  return {
    struktur: {
      pokok: Math.max(0, angka(s.pokok)),
      tunjanganJabatan: nilai.tunjanganJabatan,
      tunjanganTransport: nilai.tunjanganTransport,
      tunjanganMakan: nilai.tunjanganMakan,
      tunjanganKehadiran: nilai.tunjanganKehadiran,
      // Explicit, not silent: the backend carries no TER category, so the
      // local preview assumes 'A' until HR picks the real one.
      kategoriTer: 'A',
    },
    bank: teks(s.bank_nama),
    rekening: teks(s.bank_no),
    npwp: teks(s.npwp),
    ptkp: teks(s.ptkp, 'TK/0'),
    probation: s.probation === true,
  };
}

export interface BarisSlipServer {
  kru: string;
  nama: string;
  bank: string;
  rekening: string;
  slip: SlipHitung;
}

/** Map one frozen HrisPayrollSlip snapshot → local slip row (no recompute). */
export function petakanSlip(s: Skema['HrisPayrollSlip']): BarisSlipServer {
  const kry = (s.bpjs_karyawan ?? {}) as Record<string, unknown>;
  const prs = (s.bpjs_perusahaan ?? {}) as Record<string, unknown>;
  const kryTotal = angka(kry.total, angka(kry.kesehatan) + angka(kry.jht) + angka(kry.jp));
  const prsTotal = angka(prs.total, angka(prs.kesehatan) + angka(prs.jht) + angka(prs.jp) + angka(prs.jkk) + angka(prs.jkm));
  return {
    kru: teks(s.user_id),
    nama: teks(s.nama, teks(s.user_id)),
    bank: teks(s.bank_nama),
    rekening: teks(s.bank_no),
    slip: {
      pokok: angka(s.pokok),
      tunjanganJabatan: angka(s.tunjangan_jabatan),
      transportMakan: angka(s.transport_makan),
      tunjanganKehadiran: angka(s.tunjangan_kehadiran),
      lembur: angka(s.lembur),
      thr: angka(s.thr),
      rapel: angka(s.rapel),
      tunjanganPajak: angka(s.tunjangan_pajak),
      klaim: angka(s.klaim),
      brutoPajak: angka(s.bruto_pajak),
      upahBpjs: angka(s.upah_bpjs),
      pphTer: angka(s.pph_ter),
      bpjsKaryawan: {
        kesehatan: angka(kry.kesehatan),
        jht: angka(kry.jht),
        jp: angka(kry.jp),
        total: kryTotal,
      },
      bpjsPerusahaan: {
        kesehatan: angka(prs.kesehatan),
        jht: angka(prs.jht),
        jp: angka(prs.jp),
        jkk: angka(prs.jkk),
        jkm: angka(prs.jkm),
        total: prsTotal,
      },
      dendaTelat: angka(s.denda_telat),
      dendaAlpa: angka(s.denda_alpa),
      thp: angka(s.thp),
      adalahDesember: teks(s.bulan).endsWith('-12'),
      faktorProrata: 1,
    },
  };
}

export interface RunServer {
  bulan: string;
  status: 'DRAF' | 'REVIEW' | 'TERKUNCI';
  sidik_draf: string;
  disetujui_finance: boolean;
  disetujui_finance_oleh: string;
  kunci_oleh: string;
}

/** Map one HrisPayrollRun header → local run state (no local recompute). */
export function petakanRun(s: Skema['HrisPayrollRun']): RunServer {
  const status = teks(s.status);
  return {
    bulan: teks(s.bulan),
    status: status === 'TERKUNCI' ? 'TERKUNCI' : status === 'REVIEW' ? 'REVIEW' : 'DRAF',
    sidik_draf: teks(s.sidik_draf),
    disetujui_finance: s.disetujui_finance === true,
    disetujui_finance_oleh: teks(s.disetujui_finance_oleh),
    kunci_oleh: teks(s.kunci_oleh),
  };
}

export interface DrafServer extends RunServer {
  baris: BarisSlipServer[];
  total_thp: number;
  jumlah_baris: number;
}

/** Map one HrisPayrollDraf (computed server-side) → snapshot rows + totals. */
export function petakanDraf(s: Skema['HrisPayrollDraf']): DrafServer {
  const mentah = Array.isArray(s.baris) ? (s.baris as unknown as Skema['HrisPayrollSlip'][]) : [];
  const baris = mentah.map((b) => petakanSlip(b));
  return {
    ...petakanRun(s),
    baris,
    total_thp: angka(s.total_thp, baris.reduce((a, b) => a + b.slip.thp, 0)),
    jumlah_baris: angka(s.jumlah_baris, baris.length),
  };
}

export interface BarisLaporanServer {
  user_id: string;
  nama: string;
  divisi: string;
  total: number;
}

export interface LaporanServer {
  bulan: string;
  divisi: string | null;
  baris: BarisLaporanServer[];
  jumlah_orang: number;
  total: number;
}

/** Map one HrisPayrollLaporan (employer-cost total) → local report. */
export function petakanLaporan(s: Skema['HrisPayrollLaporan']): LaporanServer {
  const mentah = Array.isArray(s.baris) ? (s.baris as unknown as Record<string, unknown>[]) : [];
  const baris = mentah.map((b) => ({
    user_id: teks(b.user_id),
    nama: teks(b.nama, teks(b.user_id)),
    divisi: teks(b.divisi, '—'),
    total: angka(b.total),
  }));
  return {
    bulan: teks(s.bulan),
    divisi: typeof s.divisi === 'string' ? s.divisi : null,
    baris,
    jumlah_orang: angka(s.jumlah_orang, baris.length),
    total: angka(s.total, baris.reduce((a, b) => a + b.total, 0)),
  };
}

// ---------------------------------------------------------------------------
// Typed server operations used by the six screens. Each goes through
// payrollApi (mode-checked there) and maps the snake_case payload to the
// local type; 403/409/422 keep their ApiError code with an Indonesian message.
// ---------------------------------------------------------------------------

export interface MasukLemburServer {
  tanggal: string;
  mulai: string;
  selesai: string;
  alasan: string;
  pra_setuju: boolean;
  dispensasi?: boolean;
  idempotency_key?: string;
}

/** Crew submit: POST /lembur (201 replay 200) → mapped proposal. */
export async function kirimLemburServer(masuk: MasukLemburServer): Promise<PengajuanLembur> {
  const body: Record<string, unknown> = {
    tanggal: masuk.tanggal,
    mulai: masuk.mulai,
    selesai: masuk.selesai,
    alasan: masuk.alasan,
    pra_setuju: masuk.pra_setuju,
  };
  if (masuk.dispensasi !== undefined) body.dispensasi = masuk.dispensasi;
  if (masuk.idempotency_key) body.idempotency_key = masuk.idempotency_key;
  const jawab = await payrollApi.post<Skema['HrisLembur']>('/lembur', body);
  return petakanLembur(jawab);
}

/** Head/HR decision: POST /lembur/{id}/kepala|hr {status, nota?} → mapped row. */
export async function putuskanLemburServer(
  id: string,
  setuju: boolean,
  tahap: 'kepala' | 'hr',
  nota?: string,
): Promise<PengajuanLembur> {
  const body: Record<string, unknown> = { status: setuju ? 'DISETUJUI' : 'DITOLAK' };
  if (nota !== undefined && nota.trim() !== '') body.nota = nota.trim();
  const jawab = await payrollApi.post<Skema['HrisLembur']>(
    `/lembur/${encodeURIComponent(id)}/${tahap === 'kepala' ? 'kepala' : 'hr'}`,
    body,
  );
  return petakanLembur(jawab);
}

export interface MasukKlaimServer {
  tanggal: string;
  kategori: string;
  nominal: number;
  struk_nama: string;
  idempotency_key?: string;
}

/** Crew submit: POST /klaim (struk_nama = receipt FILE NAME) → mapped proposal. */
export async function kirimKlaimServer(masuk: MasukKlaimServer): Promise<PengajuanKlaim> {
  const body: Record<string, unknown> = {
    tanggal: masuk.tanggal,
    kategori: masuk.kategori,
    nominal: masuk.nominal,
    struk_nama: masuk.struk_nama,
  };
  if (masuk.idempotency_key) body.idempotency_key = masuk.idempotency_key;
  const jawab = await payrollApi.post<Skema['HrisKlaim']>('/klaim', body);
  return petakanKlaim(jawab);
}

/** Head/HR decision: POST /klaim/{id}/kepala|hr {status, nota?} → mapped row. */
export async function putuskanKlaimServer(
  id: string,
  setuju: boolean,
  tahap: 'kepala' | 'hr',
  nota?: string,
): Promise<PengajuanKlaim> {
  const body: Record<string, unknown> = { status: setuju ? 'DISETUJUI' : 'DITOLAK' };
  if (nota !== undefined && nota.trim() !== '') body.nota = nota.trim();
  const jawab = await payrollApi.post<Skema['HrisKlaim']>(
    `/klaim/${encodeURIComponent(id)}/${tahap === 'kepala' ? 'kepala' : 'hr'}`,
    body,
  );
  return petakanKlaim(jawab);
}

/** HR read: GET /struktur/:id (?user_id=) → structure + meta. */
export async function muatStrukturServer(userId: string): Promise<StrukturServer> {
  const jawab = await payrollApi.get<Skema['HrisGajiStruktur']>(`/struktur/${encodeURIComponent(userId)}`);
  return petakanStruktur(jawab);
}

export interface MetaTulisServer {
  bank: string;
  rekening: string;
  npwp: string;
  ptkp: string;
  probation: boolean;
}

/** HR write: PUT /struktur/:id {pokok, tunjangan[], bank_*, npwp, ptkp, probation}. */
export async function simpanStrukturServer(
  userId: string,
  struktur: import('./payroll-store/tipe').StrukturGaji,
  meta: MetaTulisServer,
): Promise<StrukturServer> {
  const tunjangan = [
    { nama: 'Jabatan', ...komponenTulis(struktur.tunjanganJabatan) },
    { nama: 'Transport', ...komponenTulis(struktur.tunjanganTransport) },
    { nama: 'Makan', ...komponenTulis(struktur.tunjanganMakan) },
    { nama: 'Kehadiran', ...komponenTulis(struktur.tunjanganKehadiran) },
  ];
  const jawab = await payrollApi.post<Skema['HrisGajiStruktur']>(`/struktur/${encodeURIComponent(userId)}`, {
    pokok: struktur.pokok,
    tunjangan,
    bank_nama: meta.bank,
    bank_no: meta.rekening,
    npwp: meta.npwp,
    ptkp: meta.ptkp,
    probation: meta.probation,
  });
  return petakanStruktur(jawab);
}

function komponenTulis(k: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean }): {
  nominal: number;
  kena_pajak: boolean;
  kena_bpjs: boolean;
} {
  return { nominal: k.nilai, kena_pajak: k.kenaPajak, kena_bpjs: k.kenaBpjs };
}

export interface OpsiSusunServer {
  hari_raya?: string;
  baris?: Array<{
    user_id: string;
    hadir?: number;
    hari_kerja?: number;
    prorata_hari?: number;
    telat_kali?: number;
    alpa_hari?: number;
    masa_kerja_bulan?: number;
    thr_manual?: boolean;
  }>;
}

/** HR draft: POST /run/:bulan/susun → server-computed snapshot rows. */
export async function susunRunServer(bulan: string, opsi?: OpsiSusunServer): Promise<DrafServer> {
  const body: Record<string, unknown> = {};
  if (opsi?.hari_raya) body.hari_raya = opsi.hari_raya;
  if (opsi?.baris) body.baris = opsi.baris;
  const jawab = await payrollApi.post<Skema['HrisPayrollDraf']>(`/runs/${encodeURIComponent(bulan)}/susun`, body);
  return petakanDraf(jawab);
}

/** Finance approval: POST /run/:bulan/setuju → binds server sidik_draf. */
export async function setujuRunServer(bulan: string): Promise<RunServer> {
  const jawab = await payrollApi.post<Skema['HrisPayrollRun']>(`/runs/${encodeURIComponent(bulan)}/setuju`, {});
  return petakanRun(jawab);
}

/** Owner lock: POST /run/:bulan/kunci → 422 when unapproved/queue non-empty, 409 when already locked. */
export async function kunciRunServer(bulan: string): Promise<RunServer> {
  const jawab = await payrollApi.post<Skema['HrisPayrollRun']>(`/runs/${encodeURIComponent(bulan)}/kunci`, {});
  return petakanRun(jawab);
}

export interface RapelServer {
  id: string;
  bulanBerikut: string;
  selisih: number;
}

/** HR correction: POST /run/:bulan/rapel {user_id, selisih, alasan?} → signed rapel. */
export async function rapelRunServer(
  bulan: string,
  masuk: { user_id: string; selisih: number; alasan?: string },
): Promise<RapelServer> {
  const body: Record<string, unknown> = { user_id: masuk.user_id, selisih: masuk.selisih };
  if (masuk.alasan !== undefined && masuk.alasan.trim() !== '') body.alasan = masuk.alasan.trim();
  const jawab = await payrollApi.post<Skema['HrisPayrollRapel']>(`/runs/${encodeURIComponent(bulan)}/rapel`, body);
  return { id: teks(jawab.id), bulanBerikut: teks(jawab.bulan_target), selisih: angka(jawab.selisih) };
}

/** ESS read: GET /slip?bulan= → frozen row, or null when the month has no locked row. */
export async function muatSlipServer(bulan: string): Promise<BarisSlipServer | null> {
  const jawab = await payrollApi.get<Skema['HrisPayrollSlip'] | null>(`/slip?bulan=${encodeURIComponent(bulan)}`);
  if (!jawab || typeof jawab !== 'object') return null;
  return petakanSlip(jawab);
}

/** HR report: GET /laporan?bulan=&divisi= → employer-cost total + per-person rows. */
export async function muatLaporanServer(bulan: string, divisi?: string): Promise<LaporanServer> {
  const query = `/laporan?bulan=${encodeURIComponent(bulan)}${divisi ? `&divisi=${encodeURIComponent(divisi)}` : ''}`;
  const jawab = await payrollApi.get<Skema['HrisPayrollLaporan']>(query);
  return petakanLaporan(jawab);
}
