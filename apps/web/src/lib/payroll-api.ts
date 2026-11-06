// Payroll HTTP layer: every read and write goes to the HRIS API with the login
// Bearer token, and screens only ever see the mapped types below. Payroll math
// resolves on the server; run, slip and report rows are shown as received.

import { ApiError, pesanError, type components } from '@laksamana/api';
import { klien } from './api';
import { unduhTerlindungi } from './unduh';
import type { PengajuanKlaim } from './klaim/aturan';
import type { PengajuanLembur } from './lembur/aturan';
import { kategoriTerDariPtkp, type SlipHitung, type StrukturGaji } from './payroll/hitung';
import { normalkanPengaturan, type KategoriKlaim, type PengaturanPayroll } from './payroll/pengaturan';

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

export type PengaturanServer = PengaturanPayroll & { versi: number };

function pengaturanDariServer(mentah: Record<string, unknown>): PengaturanServer {
  const isi = { ...mentah, plafonKlaim: plafonDariServer(mentah.plafonKlaim), pembulatan: mentah.pembulatan === 'satuan' ? 'tanpa' : mentah.pembulatan };
  return { ...normalkanPengaturan(isi), versi: angka(mentah.versi) };
}

/** HR settings. versi 0 means nobody saved yet: the form shows starter values. */
export async function muatPengaturan(): Promise<PengaturanServer> {
  return panggil(async () => pengaturanDariServer(await klien.get<Record<string, unknown>>(`${AWAL}/pengaturan`)));
}

/** Writes a new settings version; a partial object leaves the other keys alone. */
export async function simpanPengaturan(p: Partial<PengaturanPayroll>): Promise<PengaturanServer> {
  const { plafonKlaim, pembulatan, ...sisa } = p;
  const body: Record<string, unknown> = { ...sisa };
  if (plafonKlaim) {
    body.plafonKlaim = Object.fromEntries(
      (Object.keys(KATEGORI_SERVER) as KategoriKlaim[]).map((k) => [KATEGORI_SERVER[k], plafonKlaim[k]]),
    );
  }
  if (pembulatan) body.pembulatan = pembulatan === 'tanpa' ? 'satuan' : pembulatan;
  return panggil(async () => pengaturanDariServer(await klien.put<Record<string, unknown>>(`${AWAL}/pengaturan`, body)));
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

export interface StrukturKaryawan {
  struktur: StrukturGaji;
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
      kategoriTer: kategoriTerDariPtkp(teks(s.ptkp, 'TK/0')),
    },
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

export interface IsianMassal {
  userId: string;
  /** Current row: keeps each allowance's tax flags. */
  lama?: StrukturKaryawan;
  pokok: number;
  jabatan: number;
  transport: number;
  kehadiran: number;
  bank: string;
  rekening: string;
}

/** Saves every row or none; returns how many were saved. */
export async function simpanStrukturMassal(rows: IsianMassal[]): Promise<number> {
  const bendera = { nilai: 0, kenaPajak: true, kenaBpjs: true };
  const baris = rows.map((r) => {
    const l = r.lama?.struktur;
    return {
      user_id: r.userId,
      pokok: r.pokok,
      tunjangan: tunjanganTulis({
        tunjanganJabatan: { ...(l?.tunjanganJabatan ?? bendera), nilai: r.jabatan },
        tunjanganTransport: { ...(l?.tunjanganTransport ?? bendera), nilai: r.transport },
        tunjanganMakan: { ...(l?.tunjanganMakan ?? bendera), nilai: 0 },
        tunjanganKehadiran: { ...(l?.tunjanganKehadiran ?? bendera), nilai: r.kehadiran },
      }),
      bank_nama: r.bank,
      bank_no: r.rekening,
    };
  });
  return panggil(async () => angka((await klien.post<{ tersimpan?: unknown }>(`${AWAL}/struktur/massal`, { baris })).tersimpan));
}

export interface PerubahanGaji {
  id: string;
  berlakuBulan: string;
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
      pokok: angka(p.pokok),
      totalTunjangan: (Array.isArray(p.tunjangan) ? (p.tunjangan as BarisTunjangan[]) : []).reduce((n, t) => n + angka(t.nominal), 0),
      alasan: teks(p.alasan),
      oleh: teks(p.oleh),
    }));
  });
}

export async function jadwalkanPerubahanGaji(userId: string, berlakuBulan: string, struktur: StrukturGaji, alasan: string): Promise<void> {
  await panggil(() => klien.post(`${AWAL}/struktur/${encodeURIComponent(userId)}/perubahan`, {
    berlaku_bulan: berlakuBulan, pokok: struktur.pokok, tunjangan: tunjanganTulis(struktur), alasan,
  }));
}

export async function batalPerubahanGaji(userId: string, id: string): Promise<void> {
  await panggil(() => klien.del(`${AWAL}/struktur/${encodeURIComponent(userId)}/perubahan/${encodeURIComponent(id)}`));
}

export async function simpanStruktur(userId: string, struktur: StrukturGaji, meta: MetaStrukturTulis): Promise<StrukturKaryawan> {
  return panggil(async () =>
    petakanStruktur(
      await klien.put<Skema['HrisGajiStruktur']>(`${AWAL}/struktur/${encodeURIComponent(userId)}`, {
        pokok: struktur.pokok,
        tunjangan: tunjanganTulis(struktur),
        bank_nama: meta.bank,
        bank_no: meta.rekening,
        npwp: meta.npwp,
        ptkp: meta.ptkp,
        probation: meta.probation,
      }),
    ),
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
}

export function petakanRun(s: Omit<Skema['HrisPayrollRun'], 'status'> & { status: string }): RunKepala {
  const status = teks(s.status);
  return {
    bulan: teks(s.bulan),
    status: status === 'TERKUNCI' || status === 'REVIEW' || status === 'BELUM' ? status : 'DRAF',
    sidik_draf: teks(s.sidik_draf),
    disetujui_finance: s.disetujui_finance === true,
    disetujui_finance_oleh: teks(s.disetujui_finance_oleh),
    catatan_finance: teks(s.catatan_finance),
    kunci_oleh: teks(s.kunci_oleh),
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

export interface OrangRun {
  user_id: string;
  nama: string;
}

export interface RunBaca extends RunKepala {
  baris: BarisRun[];
  /** Employed but left out of the run. */
  peringatan: { tanpaStruktur: OrangRun[] };
  /** What still blocks the lock; empty when the owner may lock. */
  prasyarat: { kode: string; jumlah: number; pesan: string }[];
  total_thp: number;
  draf_berubah: boolean;
  masukan: { baris: MasukanBaris[]; hari_raya: string };
  keluarBulanIni: KeluarBulanIni[];
}

export function petakanRunBaca(s: Skema['HrisPayrollDraf']): RunBaca {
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
  }));
  return {
    ...petakanRun(s),
    baris,
    total_thp: angka(s.total_thp),
    peringatan: {
      tanpaStruktur: ((s.peringatan as { tanpa_struktur?: OrangRun[] } | undefined)?.tanpa_struktur) ?? [],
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
  };
}

/** Read-only: opening a screen never drafts anything. */
export async function bacaRun(b: string): Promise<RunBaca> {
  return panggil(async () => petakanRunBaca(await klien.get<Skema['HrisPayrollDraf']>(`${AWAL}/run/${bulan(b)}`)));
}

export interface OpsiSusun {
  hari_raya?: string | null;
  baris?: MasukanBaris[];
}

export async function susunRun(b: string, opsi: OpsiSusun): Promise<RunKepala> {
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollDraf']>(`${AWAL}/run/${bulan(b)}/susun`, { ...opsi })));
}

export async function setujuRun(b: string): Promise<RunKepala> {
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollRun']>(`${AWAL}/run/${bulan(b)}/setuju`, {})));
}

/** Finance sends the draft back to HR; the server refuses an empty note. */
export async function kembalikanRun(b: string, catatan: string): Promise<RunKepala> {
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollRun']>(`${AWAL}/run/${bulan(b)}/kembalikan`, { catatan })));
}

/** 422 when unapproved or the queue is not empty, 403 for anyone but the owner. */
export async function kunciRun(b: string): Promise<RunKepala> {
  return panggil(async () => petakanRun(await klien.post<Skema['HrisPayrollRun']>(`${AWAL}/run/${bulan(b)}/kunci`, {})));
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
export async function muatLaporan(b: string, divisi?: string): Promise<Laporan | null> {
  return panggil(async () => {
    try {
      const q = `${AWAL}/laporan?bulan=${bulan(b)}${divisi ? `&divisi=${encodeURIComponent(divisi)}` : ''}`;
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
