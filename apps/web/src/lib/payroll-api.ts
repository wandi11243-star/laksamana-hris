// Payroll HTTP layer: every read and write goes to the HRIS API with the login
// Bearer token, and screens only ever see the mapped types below. Payroll math
// resolves on the server; run, slip and report rows are shown as received.

import {
  ApiError,
  pesanError,
  type BodyKembalikanRun,
  type BodySetujuRun,
  type components,
  type HrisPayrollRunPersetujuan,
  type PeranPersetujuan,
  type PersetujuanPeran,
  type PersetujuanRun,
} from '@laksamana/api';
import { klien } from './api';
import { unduhTerlindungi } from './unduh';
import type { PengajuanKlaim } from './klaim/aturan';
import type { PengajuanLembur } from './lembur/aturan';
import { kategoriTerDariPtkp, type SlipHitung, type StrukturGaji } from './payroll/hitung';
import {
  normalkanPengaturan,
  type JenisHariDibayar,
  type KategoriKlaim,
  type KomponenGajiAtur,
  type PengaturanPayroll,
} from './payroll/pengaturan';

type Skema = components['schemas'];

const AWAL = '/hris/payroll';

// 403/409/422 surface as Indonesian messages; the ApiError shape (code/status)
// stays so callers can still branch on sesiMati and friends.
async function panggil<T>(jalan: () => Promise<T>): Promise<T> {
  try {
    return await jalan();
  } catch (e) {
    if (e instanceof ApiError) e.message = pesanError(e.code, e.message);
    throw e;
  }
}

function angka(v: unknown, d = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : d;
}

function teks(v: unknown, d = ''): string {
  return typeof v === 'string' ? v : d;
}

function bulan(b: string): string {
  return encodeURIComponent(b);
}

function statusPengajuan(s: unknown): PengajuanLembur['status'] {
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

// ---------------------------------------------------------------- pengaturan

const KATEGORI_SERVER: Record<KategoriKlaim, string> = {
  bbm: 'BBM',
  parkir: 'parkir',
  atk: 'ATK',
  medis: 'medis',
  dinas: 'dinas',
};

function plafonDariServer(v: unknown): Record<KategoriKlaim, number> {
  const kategori = Object.keys(KATEGORI_SERVER) as KategoriKlaim[];
  const peta = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null;
  return Object.fromEntries(
    kategori.map((k) => [k, peta ? angka(peta[KATEGORI_SERVER[k]]) : angka(v)]),
  ) as Record<KategoriKlaim, number>;
}

export function petakanKomponenGajiDariServer(mentah: unknown): KomponenGajiAtur[] {
  if (!Array.isArray(mentah)) return [];
  return mentah.map((k) => {
    const item = (typeof k === 'object' && k !== null ? k : {}) as Record<string, unknown>;
    const dibayarRaw = Array.isArray(item.dibayar_saat)
      ? item.dibayar_saat
      : Array.isArray(item.dibayarSaat)
        ? item.dibayarSaat
        : [];
    const dibayarSaat = dibayarRaw.filter(
      (d): d is JenisHariDibayar => d === 'cuti' || d === 'ph' || d === 'izin_dibayar',
    );
    return {
      kode: teks(item.kode),
      nama: teks(item.nama),
      aktif: item.aktif !== false,
      dibayarSaat,
    };
  });
}

/** How a salary change dated inside a month pays; the server owns the rule. */
export type PergantianGaji = 'prorata' | 'bulan_berikutnya';

export type PengaturanServer = PengaturanPayroll & { versi: number; pergantianGaji: PergantianGaji };

function pengaturanDariServer(mentah: Record<string, unknown>): PengaturanServer {
  const isi = {
    ...mentah,
    plafonKlaim: plafonDariServer(mentah.plafonKlaim),
    pembulatan: mentah.pembulatan === 'satuan' ? 'tanpa' : mentah.pembulatan,
    komponenGaji: Array.isArray(mentah.komponenGaji)
      ? petakanKomponenGajiDariServer(mentah.komponenGaji)
      : undefined,
  };
  return {
    ...normalkanPengaturan(isi),
    versi: angka(mentah.versi),
    // A server that does not name the rule splits nothing: a change pays from the 1st.
    pergantianGaji: mentah.pergantianGaji === 'prorata' ? 'prorata' : 'bulan_berikutnya',
  };
}

/** HR settings. versi 0 means nobody saved yet: the form shows starter values. */
export async function muatPengaturan(): Promise<PengaturanServer> {
  return panggil(async () => pengaturanDariServer(await klien.get<Record<string, unknown>>(`${AWAL}/pengaturan`)));
}

/** Writes a new settings version; a partial object leaves the other keys alone. */
export async function simpanPengaturan(p: Partial<PengaturanPayroll>): Promise<PengaturanServer> {
  const { plafonKlaim, pembulatan, komponenGaji, ...sisa } = p;
  const body: Record<string, unknown> = { ...sisa };
  if (plafonKlaim) {
    body.plafonKlaim = Object.fromEntries(
      (Object.keys(KATEGORI_SERVER) as KategoriKlaim[]).map((k) => [KATEGORI_SERVER[k], plafonKlaim[k]]),
    );
  }
  if (pembulatan) body.pembulatan = pembulatan === 'tanpa' ? 'satuan' : pembulatan;
  // pergantianGaji has its own admin-only save below: a form that spreads the
  // loaded settings must not carry it along.
  delete body.pergantianGaji;
  if (komponenGaji) {
    body.komponenGaji = komponenGaji.map((k) => ({
      kode: k.kode,
      nama: k.nama,
      aktif: k.aktif,
      dibayar_saat: k.dibayarSaat,
    }));
  }
  return panggil(async () => pengaturanDariServer(await klien.put<Record<string, unknown>>(`${AWAL}/pengaturan`, body)));
}

/** Admin Modul HRIS only (403 otherwise). A new settings version, so an approved draft falls. */
export async function simpanPergantianGaji(nilai: PergantianGaji): Promise<PengaturanServer> {
  return panggil(async () => pengaturanDariServer(await klien.put<Record<string, unknown>>(`${AWAL}/pengaturan`, { pergantianGaji: nilai })));
}

export interface PengaturanKru {
  tarifLemburJam: number;
  maksLemburJamHari: number;
  overtimeLeaveJam: number;
  overtimeLeaveBerlakuBulan: number;
  plafonKlaim: Record<KategoriKlaim, number>;
}

/** The figures crew forms and Kepala Divisi queues need; open to every login. */
export async function muatPengaturanKru(): Promise<PengaturanKru> {
  return panggil(async () => {
    const m = await klien.get<Record<string, unknown>>(`${AWAL}/pengaturan/kru`);
    return {
      tarifLemburJam: angka(m.tarifLemburJam),
      maksLemburJamHari: angka(m.maksLemburJamHari),
      overtimeLeaveJam: angka(m.overtimeLeaveJam),
      overtimeLeaveBerlakuBulan: angka(m.overtimeLeaveBerlakuBulan),
      plafonKlaim: plafonDariServer(m.plafonKlaim),
    };
  });
}

// -------------------------------------------------------------------- lembur

export function petakanLembur(s: Skema['HrisLembur']): PengajuanLembur {
  return {
    id: teks(s.id),
    tanggal: teks(s.tanggal),
    mulai: teks(s.mulai),
    selesai: teks(s.selesai),
    jam: angka(s.jam),
    nominal: angka(s.nominal),
    alasan: teks(s.alasan),
    oleh: teks(s.nama, teks(s.user_id)),
    status: statusPengajuan(s.status),
    bulan: teks(s.bulan_run),
    dispensasi: s.dispensasi === true,
  };
}

export async function riwayatLemburSaya(): Promise<PengajuanLembur[]> {
  return panggil(async () => (await klien.get<Skema['HrisLembur'][]>('/hris/lembur/saya')).map(petakanLembur));
}

/** One run month: HR sees everyone, a Kepala Divisi the divisions they head. */
export async function daftarLembur(b: string): Promise<PengajuanLembur[]> {
  return panggil(async () => (await klien.get<Skema['HrisLembur'][]>(`/hris/lembur?bulan=${bulan(b)}`)).map(petakanLembur));
}

export interface MasukLemburServer {
  tanggal: string;
  mulai: string;
  selesai: string;
  alasan: string;
  pra_setuju: boolean;
  dispensasi?: boolean;
  idempotency_key: string;
}

export async function kirimLembur(masuk: MasukLemburServer): Promise<PengajuanLembur> {
  return panggil(async () => petakanLembur(await klien.post<Skema['HrisLembur']>('/hris/lembur', { ...masuk })));
}

export type TahapPutus = 'kepala' | 'hr';

function badanPutusan(setuju: boolean, nota?: string): Record<string, unknown> {
  const body: Record<string, unknown> = { status: setuju ? 'DISETUJUI' : 'DITOLAK' };
  if (nota !== undefined && nota.trim() !== '') body.nota = nota.trim();
  return body;
}

/** A rejection needs a nota for the crew (422 otherwise). */
export async function putuskanLembur(id: string, setuju: boolean, tahap: TahapPutus, nota?: string): Promise<PengajuanLembur> {
  return panggil(async () =>
    petakanLembur(await klien.post<Skema['HrisLembur']>(`/hris/lembur/${encodeURIComponent(id)}/${tahap}`, badanPutusan(setuju, nota))),
  );
}

// --------------------------------------------------------------------- klaim

export function petakanKlaim(s: Skema['HrisKlaim']): PengajuanKlaim {
  return {
    id: teks(s.id),
    kategori: teks(s.kategori).toLowerCase() as KategoriKlaim,
    nominal: angka(s.nominal),
    tanggal: teks(s.tanggal),
    strukNama: teks(s.struk_nama),
    adaStruk: s.ada_struk === true,
    oleh: teks(s.nama, teks(s.user_id)),
    status: statusPengajuan(s.status),
    bulan: teks(s.bulan_run),
  };
}

export async function riwayatKlaimSaya(): Promise<PengajuanKlaim[]> {
  return panggil(async () => (await klien.get<Skema['HrisKlaim'][]>('/hris/klaim/saya')).map(petakanKlaim));
}

/** One run month: HR sees everyone, a Kepala Divisi the divisions they head. */
export async function daftarKlaim(b: string): Promise<PengajuanKlaim[]> {
  return panggil(async () => (await klien.get<Skema['HrisKlaim'][]>(`/hris/klaim?bulan=${bulan(b)}`)).map(petakanKlaim));
}

export interface MasukKlaimServer {
  tanggal: string;
  kategori: KategoriKlaim;
  nominal: number;
  struk: string;
  struk_nama: string;
  idempotency_key: string;
}

export async function kirimKlaim(masuk: MasukKlaimServer): Promise<PengajuanKlaim> {
  return panggil(async () =>
    petakanKlaim(await klien.post<Skema['HrisKlaim']>('/hris/klaim', { ...masuk, kategori: KATEGORI_SERVER[masuk.kategori] })),
  );
}

/** A rejection needs a nota for the crew (422 otherwise). */
export async function putuskanKlaim(id: string, setuju: boolean, tahap: TahapPutus, nota?: string): Promise<PengajuanKlaim> {
  return panggil(async () =>
    petakanKlaim(await klien.post<Skema['HrisKlaim']>(`/hris/klaim/${encodeURIComponent(id)}/${tahap}`, badanPutusan(setuju, nota))),
  );
}

// ------------------------------------------------------------------ struktur

export interface BarisTunjangan {
  kode?: string;
  nama: string;
  nominal: number;
  tarifHarian?: number | null;
  kenaPajak: boolean;
  kenaBpjs: boolean;
}

export function petakanBarisTunjangan(r: Record<string, unknown>): BarisTunjangan {
  const baris: BarisTunjangan = {
    nama: teks(r.nama),
    nominal: Math.max(0, angka(r.nominal)),
    kenaPajak: r.kena_pajak === undefined ? (r.kenaPajak === undefined ? true : r.kenaPajak === true) : r.kena_pajak === true,
    kenaBpjs: r.kena_bpjs === undefined ? (r.kenaBpjs === undefined ? true : r.kenaBpjs === true) : r.kena_bpjs === true,
  };
  if (typeof r.kode === 'string' && r.kode.trim() !== '') {
    baris.kode = r.kode.trim().toLowerCase();
  }
  if ('tarif_harian' in r || 'tarifHarian' in r) {
    const th = r.tarif_harian !== undefined ? r.tarif_harian : r.tarifHarian;
    baris.tarifHarian = th === null ? null : (typeof th === 'number' || (typeof th === 'string' && th !== '') ? angka(th) : null);
  }
  return baris;
}

export interface StrukturKaryawan {
  struktur: StrukturGaji;
  tunjangan: BarisTunjangan[];
  bank: string;
  rekening: string;
  npwp: string;
  ptkp: string;
  probation: boolean;
}

// Server allowance rows are free-form (max 20); the form has four fixed
// components. Match by name, fill remaining slots in canonical order.
const URUT_TUNJANGAN = ['tunjanganJabatan', 'tunjanganTransport', 'tunjanganMakan', 'tunjanganKehadiran'] as const;

function kunciTunjangan(nama: string): (typeof URUT_TUNJANGAN)[number] | null {
  const n = nama.toLowerCase();
  if (n.includes('jabatan')) return 'tunjanganJabatan';
  if (n.includes('transport')) return 'tunjanganTransport';
  if (n.includes('makan')) return 'tunjanganMakan';
  if (n.includes('kehadiran') || n.includes('hadir')) return 'tunjanganKehadiran';
  return null;
}

/** Map one HrisGajiStruktur row → form structure + bank/PTKP meta. */
export function petakanStruktur(s: Skema['HrisGajiStruktur']): StrukturKaryawan {
  const mentah = Array.isArray(s.tunjangan) ? (s.tunjangan as unknown as Record<string, unknown>[]) : [];
  const tunjangan = mentah.map(petakanBarisTunjangan);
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
      kategoriTer: kategoriTerDariPtkp(teks(s.ptkp, 'TK/0')),
    },
    tunjangan,
    bank: teks(s.bank_nama),
    rekening: teks(s.bank_no),
    npwp: teks(s.npwp),
    ptkp: teks(s.ptkp, 'TK/0'),
    probation: s.probation === true,
  };
}

/** One-off line on a month's draft: a bonus or another deduction. */
export interface ItemRun {
  nama: string;
  nominal: number;
  /** Leave days this line pays out; the lock takes them off the balance. */
  kompensasi_cuti_hari?: number;
}

function itemDari(v: unknown): ItemRun[] {
  return Array.isArray(v) ? (v as ItemRun[]) : [];
}

export interface KomponenSlip {
  kode: string;
  nama: string;
  nilai: number;
}

export function petakanKomponenSlip(v: unknown): KomponenSlip[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((k): k is Record<string, unknown> => typeof k === 'object' && k !== null)
    .map((k) => ({
      kode: teks(k.kode),
      nama: teks(k.nama),
      nilai: Math.max(0, angka(k.nilai)),
    }));
}

export interface BarisSlip {
  kru: string;
  nama: string;
  bank: string;
  rekening: string;
  slip: SlipHitung;
  /** Days behind the meal allowance inside slip.transportMakan. */
  hariMakanSlip: number;
  tambahan: ItemRun[];
  potonganLain: ItemRun[];
  komponen?: KomponenSlip[];
  /** Set when the month was paid in two packages: the first day of the new one. */
  pergantianGaji?: { tanggal: string };
}

/** Map one slip row (frozen or draft) → screen type, never recomputed here. */
export function petakanSlip(s: Skema['HrisPayrollSlip']): BarisSlip {
  const kry = (s.bpjs_karyawan ?? {}) as Record<string, unknown>;
  const prs = (s.bpjs_perusahaan ?? {}) as Record<string, unknown>;
  const kryTotal = angka(kry.total, angka(kry.kesehatan) + angka(kry.jht) + angka(kry.jp));
  const prsTotal = angka(prs.total, angka(prs.kesehatan) + angka(prs.jht) + angka(prs.jp) + angka(prs.jkk) + angka(prs.jkm));
  return {
    kru: teks(s.user_id),
    nama: teks(s.nama, teks(s.user_id)),
    bank: teks(s.bank_nama),
    rekening: teks(s.bank_no),
    hariMakanSlip: angka((s as unknown as { hari_makan?: unknown }).hari_makan),
    tambahan: itemDari(s.tambahan),
    potonganLain: itemDari(s.potongan_lain),
    komponen: petakanKomponenSlip((s as unknown as { komponen?: unknown }).komponen),
    ...(s.pergantian_gaji?.tanggal ? { pergantianGaji: { tanggal: teks(s.pergantian_gaji.tanggal) } } : {}),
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


export async function muatStruktur(userId: string): Promise<StrukturKaryawan> {
  return panggil(async () => petakanStruktur(await klien.get<Skema['HrisGajiStruktur']>(`${AWAL}/struktur?user_id=${encodeURIComponent(userId)}`)));
}

export interface MetaStrukturTulis {
  bank: string;
  rekening: string;
  npwp: string;
  ptkp: string;
  probation: boolean;
  tunjangan?: BarisTunjangan[];
}

export type MasukStruktur =
  | StrukturGaji
  | {
      pokok: number;
      tunjangan?: BarisTunjangan[];
      tunjanganJabatan?: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean };
      tunjanganTransport?: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean };
      tunjanganMakan?: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean };
      tunjanganKehadiran?: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean };
    };

export function tunjanganKirim(tunjangan: BarisTunjangan[]): Record<string, unknown>[] {
  return tunjangan.map((t) => {
    const item: Record<string, unknown> = {
      nama: t.nama,
      nominal: Math.max(0, angka(t.nominal)),
      kena_pajak: t.kenaPajak,
      kena_bpjs: t.kenaBpjs,
    };
    if (typeof t.kode === 'string' && t.kode.trim() !== '') {
      item.kode = t.kode.trim().toLowerCase();
    }
    if (t.tarifHarian !== undefined && t.tarifHarian !== null) {
      item.tarif_harian = Math.max(0, angka(t.tarifHarian));
    }
    return item;
  });
}

function komponenTulis(k: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean }) {
  return { nominal: k.nilai, kena_pajak: k.kenaPajak, kena_bpjs: k.kenaBpjs };
}

function tunjanganTulis(s: Pick<StrukturGaji, 'tunjanganJabatan' | 'tunjanganTransport' | 'tunjanganMakan' | 'tunjanganKehadiran'>) {
  return [
    { nama: 'Jabatan', ...komponenTulis(s.tunjanganJabatan) },
    { nama: 'Transport', ...komponenTulis(s.tunjanganTransport) },
    { nama: 'Makan', ...komponenTulis(s.tunjanganMakan) },
    { nama: 'Kehadiran', ...komponenTulis(s.tunjanganKehadiran) },
  ];
}

export async function muatStrukturSemua(): Promise<(StrukturKaryawan & { userId: string })[]> {
  return panggil(async () => {
    const baris = await klien.get<Skema['HrisGajiStruktur'][]>(`${AWAL}/struktur/semua`);
    return (Array.isArray(baris) ? baris : []).map((s) => ({ ...petakanStruktur(s), userId: teks(s.user_id) }));
  });
}

export interface BarisFormMassal {
  karyawan: { user_id: string; nama: string; divisi: { nama: string } | null; jabatan: { nama: string } | null };
  struktur: (StrukturKaryawan & { userId: string }) | undefined;
}

/** One page of the bulk salary form, with counts over every active employee. */
export async function muatFormMassal(saring: { q: string; belum: boolean; page: number; per: number }): Promise<{ data: BarisFormMassal[]; meta: { total: number; semua: number; belum: number } }> {
  const p = new URLSearchParams({ page: String(saring.page), per_page: String(saring.per) });
  if (saring.q !== '') p.set('q', saring.q);
  if (saring.belum) p.set('belum', '1');
  return panggil(async () => {
    const r = await klien.halaman<{ karyawan: BarisFormMassal['karyawan']; struktur: Skema['HrisGajiStruktur'] | null }[], { total: number; semua: number; belum: number }>(`${AWAL}/struktur/massal?${p.toString()}`);
    return {
      meta: r.meta,
      data: r.data.map((b) => ({ karyawan: b.karyawan, struktur: b.struktur ? { ...petakanStruktur(b.struktur), userId: teks(b.struktur.user_id) } : undefined })),
    };
  });
}

export interface IsianMassal {
  userId: string;
  pokok: number;
  tunjangan?: BarisTunjangan[];
  bank?: string;
  rekening?: string;
  bank_nama?: string;
  bank_no?: string;
  /** Current row: keeps each allowance's tax flags in legacy calls. */
  lama?: StrukturKaryawan;
  jabatan?: number;
  transport?: number;
  kehadiran?: number;
}

/** Saves every row or none; returns how many were saved. */
export async function simpanStrukturMassal(rows: IsianMassal[]): Promise<number> {
  const bendera = { nilai: 0, kenaPajak: true, kenaBpjs: true };
  const baris = rows.map((r) => {
    const daftarTunjangan = Array.isArray(r.tunjangan)
      ? tunjanganKirim(r.tunjangan)
      : tunjanganTulis({
          tunjanganJabatan: { ...(r.lama?.struktur.tunjanganJabatan ?? bendera), nilai: r.jabatan ?? 0 },
          tunjanganTransport: { ...(r.lama?.struktur.tunjanganTransport ?? bendera), nilai: r.transport ?? 0 },
          tunjanganMakan: { ...(r.lama?.struktur.tunjanganMakan ?? bendera), nilai: 0 },
          tunjanganKehadiran: { ...(r.lama?.struktur.tunjanganKehadiran ?? bendera), nilai: r.kehadiran ?? 0 },
        });

    return {
      user_id: r.userId,
      pokok: r.pokok,
      tunjangan: daftarTunjangan,
      bank_nama: r.bank_nama !== undefined ? r.bank_nama : (r.bank ?? ''),
      bank_no: r.bank_no !== undefined ? r.bank_no : (r.rekening ?? ''),
    };
  });
  return panggil(async () => angka((await klien.post<{ tersimpan?: unknown }>(`${AWAL}/struktur/massal`, { baris })).tersimpan));
}

export interface PerubahanGaji {
  id: string;
  berlakuBulan: string;
  /** First day of the new pay inside berlakuBulan; null pays in full from the 1st. */
  berlakuTanggal: string | null;
  pokok: number;
  totalTunjangan: number;
  alasan: string;
  oleh: string;
}

export async function muatPerubahanGaji(userId: string): Promise<PerubahanGaji[]> {
  return panggil(async () => {
    const baris = await klien.get<Record<string, unknown>[]>(`${AWAL}/struktur/${encodeURIComponent(userId)}/perubahan`);
    return (Array.isArray(baris) ? baris : []).map((p) => ({
      id: teks(p.id),
      berlakuBulan: teks(p.berlaku_bulan),
      berlakuTanggal: teks(p.berlaku_tanggal) === '' ? null : teks(p.berlaku_tanggal),
      pokok: angka(p.pokok),
      totalTunjangan: (Array.isArray(p.tunjangan) ? (p.tunjangan as BarisTunjangan[]) : []).reduce((n, t) => n + angka(t.nominal), 0),
      alasan: teks(p.alasan),
      oleh: teks(p.oleh),
    }));
  });
}

export async function jadwalkanPerubahanGaji(
  userId: string,
  berlakuBulan: string,
  struktur: MasukStruktur,
  alasan: string,
  berlakuTanggal: string | null = null,
): Promise<void> {
  const daftarTunjangan = ('tunjangan' in struktur && Array.isArray(struktur.tunjangan))
    ? tunjanganKirim(struktur.tunjangan)
    : tunjanganTulis(struktur as StrukturGaji);
  await panggil(() => klien.post(`${AWAL}/struktur/${encodeURIComponent(userId)}/perubahan`, {
    berlaku_bulan: berlakuBulan, pokok: struktur.pokok, tunjangan: daftarTunjangan, alasan,
    ...(berlakuTanggal === null ? {} : { berlaku_tanggal: berlakuTanggal }),
  }));
}

export async function batalPerubahanGaji(userId: string, id: string): Promise<void> {
  await panggil(() => klien.del(`${AWAL}/struktur/${encodeURIComponent(userId)}/perubahan/${encodeURIComponent(id)}`));
}

export async function simpanStruktur(userId: string, struktur: MasukStruktur, meta: MetaStrukturTulis): Promise<StrukturKaryawan> {
  const daftarTunjangan = ('tunjangan' in struktur && Array.isArray(struktur.tunjangan))
    ? tunjanganKirim(struktur.tunjangan)
    : Array.isArray(meta.tunjangan)
      ? tunjanganKirim(meta.tunjangan)
      : tunjanganTulis(struktur as StrukturGaji);

  return panggil(async () =>
    petakanStruktur(
      await klien.put<Skema['HrisGajiStruktur']>(`${AWAL}/struktur/${encodeURIComponent(userId)}`, {
        pokok: struktur.pokok,
        tunjangan: daftarTunjangan,
        bank_nama: meta.bank,
        bank_no: meta.rekening,
        npwp: meta.npwp,
        ptkp: meta.ptkp,
        probation: meta.probation,
      }),
    ),
  );
}

export interface MasukSimulasiStruktur {
  pokok: number;
  tunjangan?: BarisTunjangan[];
  hari_kerja?: number;
  hariKerja?: number;
  hadir?: number;
  cuti?: number;
  ph?: number;
  izin_dibayar?: number;
  izinDibayar?: number;
  izin_tak_dibayar?: number;
  izinTakDibayar?: number;
  alpa?: number;
  telat_kali?: number;
  telatKali?: number;
  user_id?: string;
  userId?: string;
  tarif_harian?: number | null;
  tarifHarian?: number | null;
  status?: 'probation' | 'tetap';
  ptkp?: string;
}

export interface PotonganSimulasi {
  denda_telat: number;
  denda_alpa: number;
  bpjs_karyawan: {
    kesehatan: number;
    jht: number;
    jp: number;
    total: number;
  };
  pph_ter: number;
  total: number;
}

export interface HasilSimulasiStruktur {
  komponen: KomponenSlip[];
  tarif_harian: number | null;
  tarifHarian?: number | null;
  uang_makan: number;
  uangMakan?: number;
  potongan: PotonganSimulasi;
  total_potongan: number;
  totalPotongan?: number;
  thp: number;
}

export function petakanSimulasiStruktur(r: Record<string, unknown>): HasilSimulasiStruktur {
  const p = (typeof r.potongan === 'object' && r.potongan !== null ? r.potongan : {}) as Record<string, unknown>;
  const bpjs = (typeof p.bpjs_karyawan === 'object' && p.bpjs_karyawan !== null ? p.bpjs_karyawan : {}) as Record<string, unknown>;
  const tarif =
    r.tarif_harian === null || r.tarif_harian === undefined || r.tarif_harian === ''
      ? null
      : angka(r.tarif_harian);
  const uangMakan = angka(r.uang_makan);
  const totalPotongan = angka(r.total_potongan, angka(p.total));
  const thp = angka(r.thp);

  const potongan: PotonganSimulasi = {
    denda_telat: angka(p.denda_telat),
    denda_alpa: angka(p.denda_alpa),
    bpjs_karyawan: {
      kesehatan: angka(bpjs.kesehatan),
      jht: angka(bpjs.jht),
      jp: angka(bpjs.jp),
      total: angka(bpjs.total, angka(bpjs.kesehatan) + angka(bpjs.jht) + angka(bpjs.jp)),
    },
    pph_ter: angka(p.pph_ter),
    total: totalPotongan,
  };

  const komponen = petakanKomponenSlip(r.komponen);

  return {
    komponen,
    tarif_harian: tarif,
    tarifHarian: tarif,
    uang_makan: uangMakan,
    uangMakan,
    potongan,
    total_potongan: totalPotongan,
    totalPotongan,
    thp,
  };
}

/** Simulate payroll calculation without persisting (HR, Finance). */
export async function simulasiStruktur(masuk: MasukSimulasiStruktur): Promise<HasilSimulasiStruktur> {
  const hariKerja = masuk.hari_kerja ?? masuk.hariKerja ?? 26;
  const hadir = masuk.hadir ?? 0;
  const cuti = masuk.cuti ?? 0;
  const ph = masuk.ph ?? 0;
  const izinDibayar = masuk.izin_dibayar ?? masuk.izinDibayar ?? 0;
  const izinTakDibayar = masuk.izin_tak_dibayar ?? masuk.izinTakDibayar ?? 0;
  const alpa = masuk.alpa ?? 0;
  const telatKali = masuk.telat_kali ?? masuk.telatKali ?? 0;

  const tunjangan = Array.isArray(masuk.tunjangan) ? tunjanganKirim(masuk.tunjangan) : [];

  const body: Record<string, unknown> = {
    pokok: Math.max(0, angka(masuk.pokok)),
    tunjangan,
    hari_kerja: hariKerja,
    hadir,
    cuti,
    ph,
    izin_dibayar: izinDibayar,
    izin_tak_dibayar: izinTakDibayar,
    alpa,
    telat_kali: telatKali,
  };

  const userId = masuk.user_id ?? masuk.userId;
  if (userId) body.user_id = userId;

  const tarifHarian = masuk.tarif_harian !== undefined ? masuk.tarif_harian : masuk.tarifHarian;
  if (tarifHarian !== undefined) {
    body.tarif_harian = tarifHarian === null ? null : angka(tarifHarian);
  }

  if (masuk.status) body.status = masuk.status;
  if (masuk.ptkp) body.ptkp = masuk.ptkp;

  return panggil(async () =>
    petakanSimulasiStruktur(await klien.post<Record<string, unknown>>(`${AWAL}/struktur/simulasi`, body)),
  );
}

// ----------------------------------------------------------------------- run

export type StatusRun = 'BELUM' | 'DRAF' | 'REVIEW' | 'TERKUNCI';

export interface RunKepala {
  bulan: string;
  status: StatusRun;
  sidik_draf: string;
  disetujui_finance: boolean;
  disetujui_finance_oleh: string;
  /** Finance's note when the draft was returned to HR; empty otherwise. */
  catatan_finance: string;
  kunci_oleh: string;
  /** Who approved as HR, Finance and Owner; null while waiting. */
  persetujuan: PersetujuanRun;
  /** Roles the caller holds and may still approve for this draft. */
  peran_saya: PeranPersetujuan[];
}

const PERAN_VALID: readonly PeranPersetujuan[] = ['hr', 'finance', 'owner'];

function petakanPersetujuanPeran(v: unknown): PersetujuanPeran | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as { oleh?: unknown; at?: unknown };
  const at = typeof o.at === 'number' || typeof o.at === 'string' ? o.at : '';
  return { oleh: teks(o.oleh), at };
}

export function petakanRun(
  s: Omit<Skema['HrisPayrollRun'], 'status'> & { status: string } & Partial<HrisPayrollRunPersetujuan>,
): RunKepala {
  const status = teks(s.status);
  const mentah = (s.persetujuan ?? {}) as Partial<Record<PeranPersetujuan, unknown>>;
  const persetujuan: PersetujuanRun = {
    hr: petakanPersetujuanPeran(mentah.hr),
    finance: petakanPersetujuanPeran(mentah.finance),
    owner: petakanPersetujuanPeran(mentah.owner),
  };
  return {
    persetujuan,
    peran_saya: (Array.isArray(s.peran_saya) ? s.peran_saya : []).filter((p): p is PeranPersetujuan =>
      PERAN_VALID.includes(p),
    ),
    bulan: teks(s.bulan),
    status: status === 'TERKUNCI' || status === 'REVIEW' || status === 'BELUM' ? status : 'DRAF',
    sidik_draf: teks(s.sidik_draf),
    disetujui_finance: persetujuan.finance !== null || s.disetujui_finance === true,
    disetujui_finance_oleh: persetujuan.finance?.oleh ?? teks(s.disetujui_finance_oleh),
    catatan_finance: teks(s.catatan_finance),
    kunci_oleh: teks(s.kunci_oleh) || (status === 'TERKUNCI' ? (persetujuan.owner?.oleh ?? '') : ''),
  };
}

export type SumberHadir = 'absensi' | 'manual' | 'bawaan' | 'keluar';

export interface BarisRun extends BarisSlip {
  hadir: number;
  hariKerja: number;
  hariDibayar: number;
  telat: number;
  alpa: number;
  masaKerja: number;
  /** Where attendance came from: bawaan = no scheduled day, keluar = not employed this month. */
  sumberHadir: SumberHadir;
  /** Recap counts behind the line (cuti, ph, izin_dibayar, belum_dijadwalkan, ...). */
  rincianHadir: Record<string, number>;
  uangMakan: number;
  hariMakan: number;
  /** The package changes this month but the days could not be split: the whole month paid the old package. */
  pergantianTertahan?: { tanggal: string; alasan: string; pesan: string };
}

/** HR overrides per row; a null or missing key follows the attendance recap. */
export interface MasukanBaris {
  user_id: string;
  hadir?: number | null;
  hari_kerja?: number | null;
  prorata_hari?: number | null;
  telat_kali?: number | null;
  alpa_hari?: number | null;
  masa_kerja_bulan?: number | null;
  thr_manual?: number | null;
  tambahan?: ItemRun[] | null;
  potongan_lain?: ItemRun[] | null;
}

/** Someone whose last day falls in the run month, with what their unused leave would pay. */
export interface KeluarBulanIni {
  userId: string;
  nama: string;
  tanggalKeluar: string;
  sisaCuti: number;
  upahHarian: number;
  usulanKompensasi: number;
}

export interface UsulanPencairanCuti {
  userId: string;
  nama: string;
  sisaAkhirTahun: number;
  batas: number;
  hariUsulan: number;
  upahHarian: number;
  usulan: number;
  ditambahkan: boolean;
}

export interface OrangRun {
  user_id: string;
  nama: string;
}

export interface PergantianTertahan extends OrangRun {
  tanggal: string;
  alasan: string;
  pesan: string;
}

/** What the screen must know about rows it does not hold. */
export interface KolomRun {
  komponen: { kode: string; nama: string }[];
  tunjanganJabatan: boolean;
  transportMakan: boolean;
  tunjanganKehadiran: boolean;
  uangMakan: boolean;
  lembur: boolean;
  thr: boolean;
  klaim: boolean;
  rapel: boolean;
  pajak: boolean;
  bpjs: boolean;
  bonus: boolean;
  potonganLain: boolean;
  denda: boolean;
  tanpaJadwal: number;
}

export interface RunBaca extends RunKepala {
  /** One page of rows when a page was asked for, else every row. */
  baris: BarisRun[];
  /** Everyone in the run. */
  kru: { kru: string; nama: string }[];
  kolom: KolomRun;
  /** Employed but left out of the run, and package changes that could not be split by date. */
  peringatan: { tanpaStruktur: OrangRun[]; pergantianGaji: PergantianTertahan[] };
  /** What still blocks the lock; empty when the owner may lock. */
  prasyarat: { kode: string; jumlah: number; pesan: string }[];
  total_thp: number;
  draf_berubah: boolean;
  masukan: { baris: MasukanBaris[]; hari_raya: string };
  keluarBulanIni: KeluarBulanIni[];
  pencairanCuti: UsulanPencairanCuti[];
  /** A past month paid through Talenta: only a record, nothing left to do. */
  dariTalenta: boolean;
}

function petakanTertahan(o: Record<string, unknown>): { tanggal: string; alasan: string; pesan: string } {
  return { tanggal: teks(o.tanggal), alasan: teks(o.alasan), pesan: teks(o.pesan) };
}

function daftarTertahan(v: unknown): PergantianTertahan[] {
  return (Array.isArray(v) ? (v as Record<string, unknown>[]) : [])
    .map((o) => ({ user_id: teks(o.user_id), nama: teks(o.nama), ...petakanTertahan(o) }));
}

// The same columns the server reports for a paged run, for a run read whole.
function kolomDari(baris: BarisRun[]): KolomRun {
  const ada = (f: (b: BarisRun) => boolean) => baris.some(f);
  const tanpa = baris.filter((b) => !b.komponen || b.komponen.length === 0);
  const semua = baris.flatMap((b) => b.komponen ?? []);
  const komponen = [...new Map(semua.map((k) => [k.kode, { kode: k.kode, nama: k.nama }])).values()]
    .filter((k) => semua.some((x) => x.kode === k.kode && x.nilai > 0));
  return {
    komponen,
    tunjanganJabatan: tanpa.some((b) => b.slip.tunjanganJabatan > 0),
    transportMakan: tanpa.some((b) => b.slip.transportMakan > 0),
    tunjanganKehadiran: tanpa.some((b) => b.slip.tunjanganKehadiran > 0),
    uangMakan: ada((b) => b.uangMakan > 0),
    lembur: ada((b) => b.slip.lembur > 0),
    thr: ada((b) => b.slip.thr > 0),
    klaim: ada((b) => b.slip.klaim > 0),
    rapel: ada((b) => b.slip.rapel > 0),
    pajak: ada((b) => b.slip.tunjanganPajak > 0 || b.slip.pphTer > 0),
    bpjs: ada((b) => b.slip.bpjsKaryawan.total > 0),
    bonus: ada((b) => b.tambahan.length > 0),
    potonganLain: ada((b) => b.potonganLain.length > 0),
    denda: ada((b) => b.slip.dendaTelat + b.slip.dendaAlpa > 0),
    tanpaJadwal: baris.filter((b) => b.sumberHadir === 'bawaan').length,
  };
}

interface MetaRun {
  kru: { user_id: string; nama: string }[];
  kolom: Record<string, unknown>;
}

function kolomMeta(k: Record<string, unknown>): KolomRun {
  const ya = (n: string) => k[n] === true;
  return {
    komponen: Array.isArray(k.komponen) ? (k.komponen as KolomRun['komponen']) : [],
    tunjanganJabatan: ya('tunjangan_jabatan'),
    transportMakan: ya('transport_makan'),
    tunjanganKehadiran: ya('tunjangan_kehadiran'),
    uangMakan: ya('uang_makan'),
    lembur: ya('lembur'),
    thr: ya('thr'),
    klaim: ya('klaim'),
    rapel: ya('rapel'),
    pajak: ya('pajak'),
    bpjs: ya('bpjs'),
    bonus: ya('bonus'),
    potonganLain: ya('potongan_lain'),
    denda: ya('denda'),
    tanpaJadwal: angka(k.tanpa_jadwal),
  };
}

export function petakanRunBaca(s: Skema['HrisPayrollDraf'], meta?: MetaRun): RunBaca {
  const mentah = Array.isArray(s.baris) ? (s.baris as unknown as Record<string, unknown>[]) : [];
  const masukan = (s.masukan ?? {}) as { baris?: MasukanBaris[]; hari_raya?: string };
  const baris = mentah.map((b) => ({
    ...petakanSlip(b as unknown as Skema['HrisPayrollSlip']),
    hadir: angka(b.hadir),
    hariKerja: angka(b.hari_kerja),
    hariDibayar: angka(b.hari_dibayar),
    telat: angka(b.telat_kali),
    alpa: angka(b.alpa_hari),
    masaKerja: angka(b.masa_kerja_bulan),
    sumberHadir: (b.sumber_hadir === 'manual' || b.sumber_hadir === 'bawaan' || b.sumber_hadir === 'keluar' ? b.sumber_hadir : 'absensi') as SumberHadir,
    rincianHadir: (typeof b.rincian_hadir === 'object' && b.rincian_hadir !== null ? b.rincian_hadir : {}) as Record<string, number>,
    uangMakan: angka(b.uang_makan),
    hariMakan: angka(b.hari_makan),
    komponen: petakanKomponenSlip((b as unknown as { komponen?: unknown }).komponen),
    ...(typeof b.pergantian_gaji_tertahan === 'object' && b.pergantian_gaji_tertahan !== null
      ? { pergantianTertahan: petakanTertahan(b.pergantian_gaji_tertahan as Record<string, unknown>) }
      : {}),
  }));
  return {
    ...petakanRun(s),
    baris,
    kru: meta?.kru ? meta.kru.map((k) => ({ kru: k.user_id, nama: k.nama })) : baris.map((b) => ({ kru: b.kru, nama: b.nama })),
    kolom: meta?.kolom ? kolomMeta(meta.kolom) : kolomDari(baris),
    dariTalenta: meta?.kolom ? meta.kolom.talenta === true : mentah.some((b) => b.sumber === 'talenta'),
    total_thp: angka(s.total_thp),
    peringatan: {
      tanpaStruktur: ((s.peringatan as { tanpa_struktur?: OrangRun[] } | undefined)?.tanpa_struktur) ?? [],
      pergantianGaji: daftarTertahan((s.peringatan as { pergantian_gaji?: unknown } | undefined)?.pergantian_gaji),
    },
    prasyarat: Array.isArray(s.prasyarat) ? (s.prasyarat as unknown as RunBaca['prasyarat']) : [],
    draf_berubah: s.draf_berubah === true,
    masukan: { baris: Array.isArray(masukan.baris) ? masukan.baris : [], hari_raya: teks(masukan.hari_raya) },
    keluarBulanIni: (Array.isArray(s.keluar_bulan_ini) ? (s.keluar_bulan_ini as Record<string, unknown>[]) : []).map((k) => ({
      userId: teks(k.user_id),
      nama: teks(k.nama),
      tanggalKeluar: teks(k.tanggal_keluar),
      sisaCuti: angka(k.sisa_cuti),
      upahHarian: angka(k.upah_harian),
      usulanKompensasi: angka(k.usulan_kompensasi),
    })),
    pencairanCuti: (Array.isArray(s.pencairan_cuti) ? (s.pencairan_cuti as Record<string, unknown>[]) : []).map((p) => ({
      userId: teks(p.user_id),
      nama: teks(p.nama),
      sisaAkhirTahun: angka(p.sisa_akhir_tahun),
      batas: angka(p.batas),
      hariUsulan: angka(p.hari_usulan),
      upahHarian: angka(p.upah_harian),
      usulan: angka(p.usulan),
      ditambahkan: p.ditambahkan === true,
    })),
  };
}

/** Read-only: opening a screen never drafts anything. */
export async function bacaRun(b: string, halaman?: { page: number; per: number }): Promise<RunBaca> {
  return panggil(async () => {
    if (!halaman) return petakanRunBaca(await klien.get<Skema['HrisPayrollDraf']>(`${AWAL}/run/${bulan(b)}`));
    const r = await klien.halaman<Skema['HrisPayrollDraf'], MetaRun>(`${AWAL}/run/${bulan(b)}?page=${halaman.page}&per_page=${halaman.per}`);
    return petakanRunBaca(r.data, r.meta);
  });
}

export interface BulanRingkas {
  bulan: string;
  status: string;
  /** Null until the month is locked. */
  jumlahOrang: number | null;
  total: number | null;
  dariTalenta: boolean;
}

export interface TahunRingkas {
  tahun: number;
  bulan: BulanRingkas[];
  total: number;
}

export async function bacaTahun(tahun: number): Promise<TahunRingkas> {
  return panggil(async () => {
    const r = await klien.get<{ tahun: number; bulan: Record<string, unknown>[]; total_thp: number }>(`${AWAL}/tahun/${tahun}`);
    return {
      tahun: angka(r.tahun),
      total: angka(r.total_thp),
      bulan: r.bulan.map((b) => ({
        bulan: teks(b.bulan),
        status: teks(b.status, 'BELUM'),
        jumlahOrang: b.jumlah_orang == null ? null : angka(b.jumlah_orang),
        total: b.total_thp == null ? null : angka(b.total_thp),
        dariTalenta: b.dari_talenta === true,
      })),
    };
  });
}

export interface OpsiSusun {
  hari_raya?: string | null;
  baris?: MasukanBaris[];
}

export async function susunRun(b: string, opsi: OpsiSusun): Promise<RunKepala> {
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollDraf']>(`${AWAL}/run/${bulan(b)}/susun`, { ...opsi })));
}

/**
 * One call approves one role with the fingerprint the screen shows. The third
 * approval locks the run in the same call; a lock precondition error stores
 * nothing, and 409 sidik_berubah means the draft moved on.
 */
export async function setujuRun(b: string, peran: PeranPersetujuan, sidik: string): Promise<RunKepala> {
  const body: BodySetujuRun = { peran, sidik };
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollRun']>(`${AWAL}/run/${bulan(b)}/setuju`, body)));
}

/** Finance or the owner sends the draft back: every approval is voided. The server refuses an empty note. */
export async function kembalikanRun(b: string, catatan: string, peran?: PeranPersetujuan): Promise<RunKepala> {
  const body: BodyKembalikanRun = peran ? { catatan, peran } : { catatan };
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollRun']>(`${AWAL}/run/${bulan(b)}/kembalikan`, body)));
}

/** Signed correction paid in the month after `b`; the answer names that month. */
export async function rapelRun(b: string, masuk: { user_id: string; selisih: number }): Promise<{ bulanTarget: string; selisih: number }> {
  return panggil(async () => {
    const j = await klien.post<Skema['HrisPayrollRapel']>(`${AWAL}/run/${bulan(b)}/rapel`, masuk);
    return { bulanTarget: teks(j.bulan_target), selisih: angka(j.selisih) };
  });
}

export function unduhFileBank(b: string): Promise<void> {
  return unduhTerlindungi(`${AWAL}/run/${bulan(b)}/bank`, `bank-${b}.csv`);
}

export function unduhExportRun(b: string): Promise<void> {
  return unduhTerlindungi(`${AWAL}/run/${bulan(b)}/export`, `payroll-${b}.xlsx`);
}

// ---------------------------------------------------------------- slip + laporan

/** Own frozen slip (or another user's for HR/Finance), or null when the month has no locked row. */
export async function muatSlip(b: string, userId?: string): Promise<BarisSlip | null> {
  return panggil(async () => {
    const q = `/hris/slip?bulan=${bulan(b)}${userId ? `&user_id=${encodeURIComponent(userId)}` : ''}`;
    const j = await klien.get<Skema['HrisPayrollSlip'] | null>(q);
    return j && typeof j === 'object' ? petakanSlip(j) : null;
  });
}

export interface BarisLaporan {
  user_id: string;
  nama: string;
  divisi: string;
  total: number;
}

export interface Laporan {
  bulan: string;
  baris: BarisLaporan[];
  jumlah_orang: number;
  total: number;
}

/** Month report over the frozen snapshot; null while the month is not locked. */
// With `halaman` the server answers one page (totals still cover the month);
// without it every row comes back, which the export uses.
export async function muatLaporan(b: string, divisi?: string, halaman?: { page: number; per: number }): Promise<Laporan | null> {
  return panggil(async () => {
    try {
      const potong = halaman ? `&page=${halaman.page}&per_page=${halaman.per}` : '';
      const q = `${AWAL}/laporan?bulan=${bulan(b)}${divisi ? `&divisi=${encodeURIComponent(divisi)}` : ''}${potong}`;
      const s = await klien.get<Skema['HrisPayrollLaporan']>(q);
      const mentah = Array.isArray(s.baris) ? (s.baris as unknown as Record<string, unknown>[]) : [];
      const baris = mentah.map((r) => ({
        user_id: teks(r.user_id),
        nama: teks(r.nama, teks(r.user_id)),
        divisi: teks(r.divisi, '-'),
        total: angka(r.total),
      }));
      return { bulan: teks(s.bulan), baris, jumlah_orang: angka(s.jumlah_orang, baris.length), total: angka(s.total) };
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'run_belum_terkunci' || e.status === 404)) return null;
      throw e;
    }
  });
}
