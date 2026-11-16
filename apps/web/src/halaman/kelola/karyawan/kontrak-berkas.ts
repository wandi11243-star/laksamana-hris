import type { JenisKontrak, KategoriDokumen, KeputusanKontrak, Kontrak, StatusKontrak } from '@laksamana/api';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';

// Pure helpers shared by the Kontrak and Dokumen tabs and the crew profile:
// labels, file validation (same limits and wording as the API), date text.

export const LABEL_JENIS_KONTRAK: Record<JenisKontrak, string> = {
  PROBATION: 'Masa percobaan',
  PKWT: 'PKWT',
  PKWTT: 'Karyawan tetap',
  MAGANG: 'Magang',
};

export const LABEL_KEPUTUSAN: Record<KeputusanKontrak, string> = {
  DIPERPANJANG: 'Diperpanjang',
  DIANGKAT: 'Diangkat tetap',
  DIAKHIRI: 'Diakhiri',
};

export const LABEL_STATUS_KONTRAK: Record<StatusKontrak, string> = {
  AKTIF: 'Aktif',
  AKAN_DATANG: 'Akan datang',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
};

export const URUTAN_KATEGORI: KategoriDokumen[] = ['KTP', 'KK', 'NPWP', 'BPJS', 'IJAZAH', 'SERTIFIKAT', 'LAINNYA'];

export const LABEL_KATEGORI_DOKUMEN: Record<KategoriDokumen, string> = {
  KTP: 'KTP',
  KK: 'KK',
  NPWP: 'NPWP',
  BPJS: 'BPJS',
  IJAZAH: 'Ijazah',
  SERTIFIKAT: 'Sertifikat',
  LAINNYA: 'Lainnya',
};

export const BATAS_BERKAS_BYTE = 10 * 1024 * 1024;
export const TIPE_BERKAS = ['application/pdf', 'image/jpeg', 'image/png'];
export const ACCEPT_BERKAS = 'application/pdf,image/jpeg,image/png';

/** Client-side file check mirroring the API; '' when the file is acceptable. */
export function validasiBerkas(file: File): string {
  if (!TIPE_BERKAS.includes(file.type)) return 'Berkas harus PDF, JPEG, atau PNG.';
  if (file.size > BATAS_BERKAS_BYTE) return 'Berkas terlalu besar. Maksimal 10 MB.';
  return '';
}

/** "2,3 MB" / "480 KB". */
export function teksUkuran(byte: number): string {
  if (byte >= 1024 * 1024) return `${(byte / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(byte / 1024))} KB`;
}

/** The day after an ISO date, as an ISO date (UTC arithmetic, no timezone drift). */
export function hariSesudah(iso: string): string {
  const t = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t)) return '';
  return new Date(t + 86_400_000).toISOString().slice(0, 10);
}

/** "Berakhir 12 hari lagi", "Berakhir hari ini", "Sudah lewat 3 hari". */
export function teksBerakhir(sisa: number): string {
  if (sisa === 0) return 'Berakhir hari ini';
  return sisa > 0 ? `Berakhir ${sisa} hari lagi` : `Sudah lewat ${-sisa} hari`;
}

/** "Berlaku 12 hari lagi", "Berlaku hari ini", "Sudah habis 3 hari lalu". */
export function teksBerlaku(sisa: number): string {
  if (sisa === 0) return 'Berlaku sampai hari ini';
  return sisa > 0 ? `Berlaku ${sisa} hari lagi` : `Sudah habis ${-sisa} hari lalu`;
}

/** Period text: "1 Agustus 2025 sampai 5 November 2026" or "sejak 1 Agustus 2025". */
export function teksPeriode(k: Pick<Kontrak, 'mulai' | 'akhir'>): string {
  const mulai = k.mulai ? labelTanggalPanjang(k.mulai) : 'tanggal mulai belum diisi';
  return k.akhir ? `${mulai} sampai ${labelTanggalPanjang(k.akhir)}` : `Sejak ${mulai}, tanpa tanggal akhir`;
}

/** "PKWT 3 th 2 bln dari batas 5 th" (30-day months, same as the API's 365-day years). */
export function teksPkwt(totalHari: number): string {
  const tahun = Math.floor(totalHari / 365);
  const bulan = Math.floor((totalHari % 365) / 30);
  const bagian = [tahun > 0 ? `${tahun} th` : '', bulan > 0 ? `${bulan} bln` : ''].filter(Boolean).join(' ');
  return `PKWT ${bagian === '' ? '0 bln' : bagian} dari batas 5 th`;
}

/** An undecided contract that ends within 30 days or already ended needs HR's decision. */
export function perluKeputusan(k: Kontrak): boolean {
  return k.sumber === 'kontrak' && k.status === 'AKTIF' && k.keputusan === null && k.sisa_hari !== null && k.sisa_hari <= 30;
}
