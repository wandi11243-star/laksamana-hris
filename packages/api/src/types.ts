// HRIS contract types (Indonesian UI domain, English comments).
// Source of truth: laksamana-api/docs/modules/hris.md (decisions A1..O1)
// + docs/api/hris.md once backend B1 lands. This stub lets the frontend
// build before B1 merges; `pnpm gen:api` replaces the generated part.

export type ArahKetukan = 'MASUK' | 'PULANG';
export type StatusKetukan = 'VALID' | 'MENUNGGU' | 'DITOLAK';
export type AlasanAntrean =
  | 'LUAR_AREA'
  | 'TANPA_SHIFT'
  | 'HARI_LIBUR'
  | 'LUAR_SHIFT'
  | 'WAJAH'
  | 'WAJAH_KOSONG';

export interface ShiftSnapshot {
  kode: string;
  mulai: string;
  selesai: string;
  lintas_hari: boolean;
}

export interface LokasiAbsen {
  id: string;
  nama: string;
  lat: number;
  lng: number;
  radius_m: number;
  aktif: boolean;
}

export interface TodayResponse {
  shift: (ShiftSnapshot & { tanggal_kerja: string }) | null;
  ketukan: Array<{
    id: string;
    arah: ArahKetukan;
    waktu: string;
    status: StatusKetukan;
    alasan_antrean: AlasanAntrean[];
  }>;
  lokasi_terdekat: (LokasiAbsen & { jarak_m: number }) | null;
  waktu_server: string;
}

export interface PunchRequest {
  arah: ArahKetukan;
  lat: number;
  lng: number;
  akurasi: number;
  descriptor: number[];
  model: string;
  // Base64 JPEG (EXIF/GPS stripped on device), <= 5MB. Source of truth:
  // laksamana-api/docs/api/hris.md "Punch body".
  foto: string;
  alasan?: string;
}

export interface PunchResponse {
  id: string;
  status: StatusKetukan;
  alasan_antrean: AlasanAntrean[];
  duplikat?: boolean;
  berubah: number;
}

export interface QueueItem extends PunchResponse {
  user_id: string;
  nama: string;
  arah: ArahKetukan;
  divisi?: string;
  tanggal_kerja: string;
  waktu: string;
  jarak_m: number | null;
  lokasi_id: string | null;
  skor_wajah: number | null;
  alasan_kru?: string;
}

export interface DecisionRequest {
  status: 'VALID' | 'DITOLAK';
  nota?: string;
  berubah: number;
}

export interface FaceRow {
  user_id: string;
  nama: string;
  model: string;
  status: 'AKTIF' | 'DIRESET';
  consent_at: string;
}

export type HrisSettings = Record<string, unknown>;

// Leave / PH / requests (B2 surface)
export type JenisPengajuan = 'CUTI' | 'PH' | 'IZIN';
export type StatusPengajuan =
  | 'MENUNGGU'
  | 'MENUNGGU_HRD'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN';

export interface SaldoItem {
  jenis: 'PH' | 'CUTI';
  sisa: number;
  hangus_terdekat: string | null;
}

export interface Pengajuan {
  id: string;
  jenis: JenisPengajuan;
  tgl_mulai: string;
  tgl_selesai: string;
  hari: number;
  alasan: string;
  status: StatusPengajuan;
  berubah: number;
}

export interface KalenderHari {
  tanggal: string;
  nama: string;
  jenis: 'NASIONAL' | 'PERUSAHAAN';
}

// Payroll / score (B3 surface)
export interface Periode {
  bulan: string;
  status: 'TERBUKA' | 'TERKUNCI';
}

export interface PeopleScore {
  bulan: string;
  skor: number;
  komponen: Record<string, number>;
  kelengkapan: number;
  formula_versi: number;
}

export interface KpiDivisi {
  divisi: string;
  bulan: string;
  capaian: number;
  items: Array<{ nama: string; target: number; realisasi: number | null; capaian: number | null }>;
}

// Recruitment + tickets + onboarding (B5/B6 surface)
export type TahapPelamar =
  | 'BARU'
  | 'DISARING'
  | 'INTERVIEW'
  | 'DITAWARI'
  | 'DITERIMA'
  | 'DITOLAK';

export interface Lowongan {
  id: string;
  posisi: string;
  divisi: string;
  status: string;
}

export interface Tiket {
  id: string;
  judul: string;
  divisi_tujuan: string;
  status: 'Diminta' | 'Diproses' | 'Review' | 'Selesai';
}
