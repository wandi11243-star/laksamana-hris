import type { Karyawan } from '@laksamana/api';
import {
  OPSI_AGAMA, OPSI_GOLONGAN_DARAH, OPSI_STATUS_NIKAH, dukungProfilTambahan, labelOpsi, type KolomTambahan,
} from './profil-tambahan';

// Talenta employee export -> HRIS profile suggestions. Pure functions: the
// sheet is read in the browser and nothing is sent anywhere until HR confirms
// a preview. Each Talenta column maps to one profile field through FIELD, so a
// new profile field is one more entry there plus its reader in `usulanBaris`.

export type FieldImpor = 'tanggal_lahir' | 'jenis_kelamin' | 'alamat' | 'nik' | 'tanggal_gabung' | 'atasan_user_id' | KolomTambahan;

export const LABEL_FIELD: Record<FieldImpor, string> = {
  tanggal_lahir: 'Tanggal lahir',
  jenis_kelamin: 'Jenis kelamin',
  alamat: 'Alamat',
  nik: 'NIK',
  tanggal_gabung: 'Tanggal gabung',
  atasan_user_id: 'Atasan',
  tempat_lahir: 'Tempat lahir',
  agama: 'Agama',
  status_nikah: 'Status nikah',
  golongan_darah: 'Golongan darah',
  alamat_ktp: 'Alamat KTP',
  bpjs_tk: 'BPJS Ketenagakerjaan',
  bpjs_kes: 'BPJS Kesehatan',
};

/** One employee row of the Talenta sheet, values already trimmed to text. */
export interface BarisTalenta {
  /** 1-based sheet row, for messages. */
  baris: number;
  nama: string;
  email: string;
  tanggalLahir: string;
  jenisKelamin: string;
  alamat: string;
  alamatKtp: string;
  nik: string;
  tanggalGabung: string;
  atasan: string;
  tempatLahir: string;
  agama: string;
  statusNikah: string;
  golonganDarah: string;
  bpjsTk: string;
  bpjsKes: string;
}

export type CaraCocok = 'email' | 'nama';

export interface Usulan {
  field: FieldImpor;
  label: string;
  /** Value sent to the API. */
  baru: string;
  /** Text shown to HR. */
  teksLama: string;
  teksBaru: string;
  /** `isi`: the field is empty today. `beda`: it holds another value. */
  jenis: 'isi' | 'beda';
}

export interface Dilewati {
  field: FieldImpor;
  label: string;
  alasan: string;
}

export interface HasilBaris {
  sumber: BarisTalenta;
  status: 'cocok' | 'tidak-ada' | 'ganda';
  karyawan: Karyawan | null;
  cara: CaraCocok | null;
  usulan: Usulan[];
  dilewati: Dilewati[];
  /** Fields that already hold the Talenta value. */
  sama: number;
}

const HEADER = {
  nama: ['full name'],
  email: ['email'],
  tanggalLahir: ['birth date'],
  jenisKelamin: ['gender'],
  alamat: ['residential address'],
  alamatKtp: ['citizen id address'],
  nik: ['nik (npwp 16 digit)', 'npwp 16 digit (new)'],
  tanggalGabung: ['join date'],
  atasan: ['approval line'],
  tempatLahir: ['birth place'],
  agama: ['religion'],
  statusNikah: ['marital status'],
  golonganDarah: ['blood type'],
  bpjsTk: ['bpjs ketenagakerjaan'],
  bpjsKes: ['bpjs kesehatan'],
} as const;

const EPOCH_EXCEL = Date.UTC(1899, 11, 30);

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function tanggalNyata(tahun: number, bulan: number, hari: number): string {
  const d = new Date(Date.UTC(tahun, bulan - 1, hari));
  if (d.getUTCFullYear() !== tahun || d.getUTCMonth() !== bulan - 1 || d.getUTCDate() !== hari) return '';
  return `${tahun}-${pad(bulan)}-${pad(hari)}`;
}

/** YYYY-MM-DD from ISO text, DD/MM/YYYY, an Excel serial number or a Date; '' when it is none of them. */
export function tanggalIso(nilai: unknown): string {
  if (nilai instanceof Date) {
    return Number.isNaN(nilai.getTime()) ? '' : tanggalNyata(nilai.getUTCFullYear(), nilai.getUTCMonth() + 1, nilai.getUTCDate());
  }
  if (typeof nilai === 'number') {
    if (!Number.isFinite(nilai) || nilai < 1 || nilai > 80000) return '';
    const d = new Date(EPOCH_EXCEL + Math.floor(nilai) * 86_400_000);
    return tanggalNyata(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const teks = typeof nilai === 'string' ? nilai.trim() : '';
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(teks);
  if (iso) return tanggalNyata(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(teks);
  if (dmy) return tanggalNyata(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  return '';
}

function teks(nilai: unknown): string {
  if (nilai === null || nilai === undefined) return '';
  if (nilai instanceof Date) return tanggalIso(nilai);
  return String(nilai).replace(/\s+/g, ' ').trim();
}

/** Lower-case letters and digits only, accents folded, so "M. Rizki  Arfan" matches "m rizki arfan". */
export function kunciNama(nama: string): string {
  return nama.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function kunciEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Rows of the first sheet (header row included) -> employees. `galat` when it is not a Talenta employee export. */
export function bacaTalenta(rows: unknown[][]): { baris: BarisTalenta[]; galat: '' } | { baris: []; galat: string } {
  const awal = rows.findIndex((r) => r.some((c) => teks(c).toLowerCase() === 'full name'));
  if (awal < 0) return { baris: [], galat: 'Kolom Full Name tidak ditemukan. Pakai berkas ekspor data karyawan dari Talenta.' };
  const kepala = (rows[awal] ?? []).map((c) => teks(c).toLowerCase());
  const kolom = (nama: readonly string[]): number => kepala.findIndex((h) => nama.includes(h));
  const indeks = Object.fromEntries(Object.entries(HEADER).map(([k, v]) => [k, kolom(v)])) as Record<keyof typeof HEADER, number>;
  const baca = (r: unknown[], k: keyof typeof HEADER): string => (indeks[k] >= 0 ? teks(r[indeks[k]]) : '');
  const tgl = (r: unknown[], k: keyof typeof HEADER): string => {
    const mentah = indeks[k] >= 0 ? r[indeks[k]] : '';
    return tanggalIso(mentah) || teks(mentah);
  };
  const baris: BarisTalenta[] = [];
  rows.slice(awal + 1).forEach((r, i) => {
    const nama = baca(r, 'nama');
    if (nama === '') return;
    baris.push({
      baris: awal + i + 2,
      nama,
      email: baca(r, 'email'),
      tanggalLahir: tgl(r, 'tanggalLahir'),
      jenisKelamin: baca(r, 'jenisKelamin'),
      alamat: baca(r, 'alamat'),
      alamatKtp: baca(r, 'alamatKtp'),
      nik: baca(r, 'nik'),
      tanggalGabung: tgl(r, 'tanggalGabung'),
      atasan: baca(r, 'atasan'),
      tempatLahir: baca(r, 'tempatLahir'),
      agama: baca(r, 'agama'),
      statusNikah: baca(r, 'statusNikah'),
      golonganDarah: baca(r, 'golonganDarah'),
      bpjsTk: baca(r, 'bpjsTk'),
      bpjsKes: baca(r, 'bpjsKes'),
    });
  });
  return baris.length === 0
    ? { baris: [], galat: 'Berkas ini tidak berisi baris karyawan.' }
    : { baris, galat: '' };
}

/** Indonesian date for the preview, "19 Mei 1999". */
export function tanggalTampil(iso: string): string {
  const [t, b, h] = iso.split('-').map(Number);
  if (!t || !b || !h) return iso || '—';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(t, b - 1, h)));
}

function jenisKelamin(teksJk: string): string {
  const k = teksJk.trim().toLowerCase();
  if (['male', 'laki-laki', 'laki laki', 'pria', 'l', 'm'].includes(k)) return 'L';
  if (['female', 'perempuan', 'wanita', 'p', 'f'].includes(k)) return 'P';
  return '';
}

/** A birth date is believable when the person was at least 14 on the join date (or today when there is none). */
function lahirMasukAkal(lahir: string, gabung: string, hariIni: string): boolean {
  const acuan = tanggalIso(gabung) || hariIni;
  const batas = `${Number(acuan.slice(0, 4)) - 14}${acuan.slice(4)}`;
  return lahir >= '1930-01-01' && lahir <= batas;
}

/** Talenta writes religion in English ("Christian", "Catholic"); HRIS keeps its own codes. */
function kodeAgama(teksAgama: string): string {
  const k = kunciNama(teksAgama);
  if (k === 'islam' || k === 'muslim') return 'ISLAM';
  if (['christian', 'kristen', 'protestan', 'protestant'].includes(k)) return 'KRISTEN';
  if (['catholic', 'katolik', 'katholik'].includes(k)) return 'KATOLIK';
  if (k === 'hindu' || k === 'hinduism') return 'HINDU';
  if (['buddha', 'buddhist', 'budha', 'buddhism'].includes(k)) return 'BUDDHA';
  if (['confucian', 'confucianism', 'konghucu', 'khonghucu'].includes(k)) return 'KONGHUCU';
  return '';
}

function kodeStatusNikah(teksStatus: string): string {
  const k = kunciNama(teksStatus);
  if (['single', 'lajang', 'belum kawin', 'belum menikah', 'unmarried'].includes(k)) return 'BELUM_KAWIN';
  if (['married', 'kawin', 'menikah'].includes(k)) return 'KAWIN';
  if (['divorced', 'cerai hidup'].includes(k)) return 'CERAI_HIDUP';
  if (['widow', 'widower', 'widowed', 'cerai mati', 'janda', 'duda'].includes(k)) return 'CERAI_MATI';
  return '';
}

function kodeGolonganDarah(teksGol: string): string {
  const m = /^(AB|A|B|O)\s*[+-]?$/i.exec(teksGol.trim());
  return m ? m[1]!.toUpperCase() : '';
}

interface Indeks {
  email: Map<string, Karyawan[]>;
  nama: Map<string, Karyawan[]>;
}

function bangunIndeks(daftar: Karyawan[]): Indeks {
  const email = new Map<string, Karyawan[]>();
  const nama = new Map<string, Karyawan[]>();
  const tambah = (m: Map<string, Karyawan[]>, kunci: string, k: Karyawan) => {
    if (kunci === '') return;
    m.set(kunci, [...(m.get(kunci) ?? []), k]);
  };
  for (const k of daftar) {
    tambah(email, kunciEmail(k.email ?? ''), k);
    tambah(nama, kunciNama(k.nama), k);
  }
  return { email, nama };
}

/** Email first (it is unique per account), then the full name; a name shared by two people is never guessed. */
function cocokkan(b: BarisTalenta, idx: Indeks): { status: HasilBaris['status']; karyawan: Karyawan | null; cara: CaraCocok | null } {
  const lewatEmail = idx.email.get(kunciEmail(b.email)) ?? [];
  if (lewatEmail.length === 1) return { status: 'cocok', karyawan: lewatEmail[0]!, cara: 'email' };
  if (lewatEmail.length > 1) return { status: 'ganda', karyawan: null, cara: null };
  const lewatNama = idx.nama.get(kunciNama(b.nama)) ?? [];
  if (lewatNama.length === 1) return { status: 'cocok', karyawan: lewatNama[0]!, cara: 'nama' };
  if (lewatNama.length > 1) return { status: 'ganda', karyawan: null, cara: null };
  return { status: 'tidak-ada', karyawan: null, cara: null };
}

interface Calon {
  field: FieldImpor;
  /** Value for the API; '' means the sheet has nothing for this field. */
  baru: string;
  teksBaru: string;
  lewati?: string;
}

function usulanBaris(b: BarisTalenta, k: Karyawan, idx: Indeks, hariIni: string): { usulan: Usulan[]; dilewati: Dilewati[]; sama: number } {
  const calon: Calon[] = [];

  if (b.tanggalLahir !== '') {
    const lahir = tanggalIso(b.tanggalLahir);
    if (lahir === '') calon.push({ field: 'tanggal_lahir', baru: '', teksBaru: '', lewati: `Tanggal lahir "${b.tanggalLahir}" tidak terbaca` });
    else if (!lahirMasukAkal(lahir, b.tanggalGabung, hariIni)) {
      calon.push({ field: 'tanggal_lahir', baru: '', teksBaru: '', lewati: `Tanggal lahir ${tanggalTampil(lahir)} tidak masuk akal, periksa di Talenta` });
    } else calon.push({ field: 'tanggal_lahir', baru: lahir, teksBaru: tanggalTampil(lahir) });
  }

  if (b.jenisKelamin !== '') {
    const jk = jenisKelamin(b.jenisKelamin);
    calon.push(jk === ''
      ? { field: 'jenis_kelamin', baru: '', teksBaru: '', lewati: `Gender "${b.jenisKelamin}" tidak dikenal` }
      : { field: 'jenis_kelamin', baru: jk, teksBaru: jk === 'L' ? 'Laki-laki' : 'Perempuan' });
  }

  // The residential address goes to Alamat. Without the ID-card field on the server, that address only stands in when this one is blank.
  const dukung = dukungProfilTambahan(k);
  const alamat = (b.alamat || (dukung ? '' : b.alamatKtp)).slice(0, 500);
  if (alamat !== '') calon.push({ field: 'alamat', baru: alamat, teksBaru: alamat });

  if (b.nik !== '') {
    const digit = b.nik.replace(/\D+/g, '');
    calon.push(digit.length === 16
      ? { field: 'nik', baru: digit, teksBaru: digit }
      : { field: 'nik', baru: '', teksBaru: '', lewati: `NIK harus 16 angka (di berkas ${digit.length})` });
  }

  const gabung = tanggalIso(b.tanggalGabung);
  if (b.tanggalGabung !== '') {
    calon.push(gabung === ''
      ? { field: 'tanggal_gabung', baru: '', teksBaru: '', lewati: `Tanggal gabung "${b.tanggalGabung}" tidak terbaca` }
      : { field: 'tanggal_gabung', baru: gabung, teksBaru: tanggalTampil(gabung) });
  }

  if (b.atasan !== '') {
    const cocok = idx.nama.get(kunciNama(b.atasan)) ?? [];
    if (cocok.length === 0) calon.push({ field: 'atasan_user_id', baru: '', teksBaru: '', lewati: `Atasan "${b.atasan}" tidak ada di daftar karyawan aktif` });
    else if (cocok.length > 1) calon.push({ field: 'atasan_user_id', baru: '', teksBaru: '', lewati: `Atasan "${b.atasan}" ada dua orang dengan nama sama` });
    else if (cocok[0]!.user_id === k.user_id) calon.push({ field: 'atasan_user_id', baru: '', teksBaru: '', lewati: 'Atasan di Talenta orang itu sendiri' });
    else calon.push({ field: 'atasan_user_id', baru: cocok[0]!.user_id, teksBaru: cocok[0]!.nama });
  }

  if (dukung) {
    if (b.tempatLahir !== '') calon.push({ field: 'tempat_lahir', baru: b.tempatLahir.slice(0, 80), teksBaru: b.tempatLahir.slice(0, 80) });
    if (b.agama !== '') {
      const kode = kodeAgama(b.agama);
      calon.push(kode === ''
        ? { field: 'agama', baru: '', teksBaru: '', lewati: `Agama "${b.agama}" tidak dikenal` }
        : { field: 'agama', baru: kode, teksBaru: labelOpsi(OPSI_AGAMA, kode) });
    }
    if (b.statusNikah !== '') {
      const kode = kodeStatusNikah(b.statusNikah);
      calon.push(kode === ''
        ? { field: 'status_nikah', baru: '', teksBaru: '', lewati: `Status nikah "${b.statusNikah}" tidak dikenal` }
        : { field: 'status_nikah', baru: kode, teksBaru: labelOpsi(OPSI_STATUS_NIKAH, kode) });
    }
    if (b.golonganDarah !== '') {
      const kode = kodeGolonganDarah(b.golonganDarah);
      calon.push(kode === ''
        ? { field: 'golongan_darah', baru: '', teksBaru: '', lewati: `Golongan darah "${b.golonganDarah}" tidak dikenal` }
        : { field: 'golongan_darah', baru: kode, teksBaru: labelOpsi(OPSI_GOLONGAN_DARAH, kode) });
    }
    if (b.alamatKtp !== '') calon.push({ field: 'alamat_ktp', baru: b.alamatKtp.slice(0, 500), teksBaru: b.alamatKtp.slice(0, 500) });
    for (const [field, mentah, label] of [['bpjs_tk', b.bpjsTk, 'BPJS Ketenagakerjaan'], ['bpjs_kes', b.bpjsKes, 'BPJS Kesehatan']] as const) {
      if (mentah === '') continue;
      const digit = mentah.replace(/\D+/g, '');
      calon.push(digit.length >= 8 && digit.length <= 20
        ? { field, baru: digit, teksBaru: digit }
        : { field, baru: '', teksBaru: '', lewati: `Nomor ${label} harus 8 sampai 20 angka (di berkas ${digit.length})` });
    }
  }

  const kini: Record<FieldImpor, { nilai: string; teks: string }> = {
    tanggal_lahir: { nilai: k.tanggal_lahir ?? '', teks: k.tanggal_lahir ? tanggalTampil(k.tanggal_lahir) : '' },
    jenis_kelamin: { nilai: k.jenis_kelamin ?? '', teks: k.jenis_kelamin === 'L' ? 'Laki-laki' : k.jenis_kelamin === 'P' ? 'Perempuan' : '' },
    alamat: { nilai: k.alamat ?? '', teks: k.alamat ?? '' },
    nik: { nilai: k.nik ?? '', teks: k.nik ?? '' },
    tanggal_gabung: { nilai: k.tanggal_gabung ?? '', teks: k.tanggal_gabung ? tanggalTampil(k.tanggal_gabung) : '' },
    atasan_user_id: { nilai: k.atasan_user_id ?? '', teks: k.atasan_user_id ? (k.atasan?.nama ?? k.atasan_user_id) : '' },
    tempat_lahir: { nilai: k.tempat_lahir ?? '', teks: k.tempat_lahir ?? '' },
    agama: { nilai: k.agama ?? '', teks: labelOpsi(OPSI_AGAMA, k.agama) },
    status_nikah: { nilai: k.status_nikah ?? '', teks: labelOpsi(OPSI_STATUS_NIKAH, k.status_nikah) },
    golongan_darah: { nilai: k.golongan_darah ?? '', teks: labelOpsi(OPSI_GOLONGAN_DARAH, k.golongan_darah) },
    alamat_ktp: { nilai: k.alamat_ktp ?? '', teks: k.alamat_ktp ?? '' },
    bpjs_tk: { nilai: k.bpjs_tk ?? '', teks: k.bpjs_tk ?? '' },
    bpjs_kes: { nilai: k.bpjs_kes ?? '', teks: k.bpjs_kes ?? '' },
  };

  const usulan: Usulan[] = [];
  const dilewati: Dilewati[] = [];
  let sama = 0;
  for (const c of calon) {
    const label = LABEL_FIELD[c.field];
    if (c.lewati) {
      dilewati.push({ field: c.field, label, alasan: c.lewati });
      continue;
    }
    const ada = kini[c.field];
    const efektif = c.field === 'atasan_user_id' ? (k.atasan?.user_id ?? '') : ada.nilai;
    const serupa = ['alamat', 'alamat_ktp', 'tempat_lahir'].includes(c.field) ? kunciNama(efektif) === kunciNama(c.baru) : efektif === c.baru;
    if (serupa) {
      sama += 1;
      continue;
    }
    usulan.push({ field: c.field, label, baru: c.baru, teksLama: ada.teks, teksBaru: c.teksBaru, jenis: ada.nilai === '' ? 'isi' : 'beda' });
  }
  return { usulan, dilewati, sama };
}

/** `daftar` is the active Karyawan list (with personal data); `hariIni` is YYYY-MM-DD. */
export function susunHasil(baris: BarisTalenta[], daftar: Karyawan[], hariIni: string): HasilBaris[] {
  const idx = bangunIndeks(daftar);
  return baris.map((b) => {
    const c = cocokkan(b, idx);
    if (c.status !== 'cocok' || !c.karyawan) return { sumber: b, ...c, usulan: [], dilewati: [], sama: 0 };
    return { sumber: b, ...c, ...usulanBaris(b, c.karyawan, idx, hariIni) };
  });
}

export function kunciUsulan(userId: string, field: FieldImpor): string {
  return `${userId}:${field}`;
}

export interface Permintaan {
  karyawan: Karyawan;
  fields: FieldImpor[];
  body: Record<string, string | number>;
}

/** One PATCH body per person holding only the ticked fields; people with nothing ticked are left out. */
export function susunPermintaan(hasil: HasilBaris[], dipilih: (u: Usulan, k: Karyawan) => boolean): Permintaan[] {
  const out: Permintaan[] = [];
  for (const h of hasil) {
    const k = h.karyawan;
    if (!k) continue;
    const ambil = h.usulan.filter((u) => dipilih(u, k));
    if (ambil.length === 0) continue;
    const body: Record<string, string | number> = { berubah: k.berubah, catatan: 'Impor dari Talenta' };
    for (const u of ambil) body[u.field] = u.baru;
    out.push({ karyawan: k, fields: ambil.map((u) => u.field), body });
  }
  return out;
}

export interface Ringkasan {
  total: number;
  cocok: number;
  tidakAda: number;
  ganda: number;
  berubah: number;
  sudahSama: number;
}

export function ringkas(hasil: HasilBaris[]): Ringkasan {
  const cocok = hasil.filter((h) => h.status === 'cocok');
  return {
    total: hasil.length,
    cocok: cocok.length,
    tidakAda: hasil.filter((h) => h.status === 'tidak-ada').length,
    ganda: hasil.filter((h) => h.status === 'ganda').length,
    berubah: cocok.filter((h) => h.usulan.length > 0).length,
    sudahSama: cocok.filter((h) => h.usulan.length === 0 && h.dilewati.length === 0).length,
  };
}
