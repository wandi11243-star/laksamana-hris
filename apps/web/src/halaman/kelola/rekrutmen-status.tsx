import { ArrowUUpLeft, CheckCircle, Clock, FileText, XCircle, Gift, UsersThree } from '@phosphor-icons/react';
import type { AksiLamaran } from '@laksamana/api';

export const LABEL_AKSI_REKRUTMEN: Record<Exclude<AksiLamaran, null>, string> = {
  SARING: 'Saring',
  PANGGIL: 'Panggil',
  LIHAT_JADWAL: 'Lihat jadwal',
  CATAT_HASIL: 'Catat hasil',
  TAWARKAN: 'Tawarkan',
  CATAT_JAWABAN: 'Catat jawaban',
  LANJUTKAN_KONVERSI: 'Lanjutkan',
  JADIKAN_KARYAWAN: 'Jadikan karyawan',
  MASUKKAN_POOL: 'Masukkan ke pool',
};

export const LABEL_STATUS_REKRUTMEN: Record<string, string> = {
  MENUNGGU_HR: 'Menunggu HR',
  MENUNGGU_SETUJU: 'Menunggu persetujuan',
  DIKEMBALIKAN: 'Perlu dilengkapi',
  DISETUJUI: 'Draf lowongan dibuat',
  DITOLAK: 'Ditolak',
  DIBATALKAN: 'Dibatalkan',
  DRAF: 'Draf siap diterbitkan',
  BUKA: 'Lowongan diterbitkan',
  TUTUP: 'Lowongan ditutup',
  BARU: 'Baru',
  PRASELEKSI: 'Menunggu seleksi',
  ARSIP: 'Diarsipkan',
  DISARING: 'Disaring',
  INTERVIEW: 'Wawancara',
  DITAWARI: 'Ditawari',
  DITERIMA: 'Diterima',
  MUNDUR: 'Mundur',
};

export const TINT_STATUS_REKRUTMEN: Record<string, string> = {
  MENUNGGU_HR: 'bg-surface-yellow text-yellow-dark',
  MENUNGGU_SETUJU: 'bg-lilac-light text-ink',
  DIKEMBALIKAN: 'bg-brand-orange-light text-ink',
  DISETUJUI: 'bg-mint-light text-ink',
  DITOLAK: 'bg-coral-light text-coral-dark',
  DIBATALKAN: 'bg-steel-light text-ink',
  DRAF: 'bg-sky-light text-ink',
  BUKA: 'bg-mint-light text-ink',
  TUTUP: 'bg-steel-light text-ink',
  BARU: 'bg-sky-light text-ink',
  PRASELEKSI: 'bg-sky-light text-ink',
  ARSIP: 'bg-steel-light text-ink',
  DISARING: 'bg-lilac-light text-ink',
  INTERVIEW: 'bg-surface-yellow text-yellow-dark',
  DITAWARI: 'bg-brand-orange-light text-ink',
  DITERIMA: 'bg-mint-light text-ink',
  MUNDUR: 'bg-steel-light text-ink',
};

/** Shown where the position would be, for a CV kept for a later vacancy. */
export const TANPA_LOWONGAN = 'Belum ada lowongan';

const LABEL_SUMBER: Record<string, string> = {
  WA: 'WhatsApp', DATANG: 'Datang langsung', RUJUKAN: 'Rujukan', MEDSOS: 'Media sosial',
  ARSIP: 'Arsip', LAINNYA: 'Lainnya', WEBSITE: 'Website',
};

export function labelSumberLamaran(sumber: string): string {
  return LABEL_SUMBER[sumber] ?? 'Lainnya';
}

export function tindakanBerikutnya(tahap: string): { ke: 'DISARING' | 'INTERVIEW' | 'DITAWARI' | 'DITERIMA'; label: string } | null {
  const berikut: Record<string, { ke: 'DISARING' | 'INTERVIEW' | 'DITAWARI' | 'DITERIMA'; label: string }> = {
    BARU: { ke: 'DISARING', label: 'Saring' },
    DISARING: { ke: 'INTERVIEW', label: 'Ajak wawancara' },
    INTERVIEW: { ke: 'DITAWARI', label: 'Tawarkan' },
    DITAWARI: { ke: 'DITERIMA', label: 'Tandai diterima' },
  };
  return berikut[tahap] ?? null;
}

/** An approved request reads as its vacancy's state once one exists. */
export function statusPermintaan(m: { status: string; lowongan_status?: string | null }): string {
  return m.status === 'DISETUJUI' && m.lowongan_status ? m.lowongan_status : m.status;
}

export function labelStatusRekrutmen(status: string): string {
  return LABEL_STATUS_REKRUTMEN[status] ?? 'Status belum dikenal';
}
export function IkonStatusRekrutmen({ status }: { status: string }) {
  const Ikon = status === 'MENUNGGU_HR' || status === 'MENUNGGU_SETUJU'
    ? Clock
    : status === 'DIKEMBALIKAN'
      ? ArrowUUpLeft
      : status === 'DITOLAK'
        ? XCircle
        : status === 'DRAF'
          ? FileText
          : CheckCircle;
  return <Ikon aria-hidden size={14} weight="bold" />;
}

export function IkonTahapLamaran({ tahap }: { tahap: string }) {
  const Ikon = tahap === 'BARU'
    ? UsersThree
    : tahap === 'DISARING'
      ? CheckCircle
      : tahap === 'INTERVIEW'
        ? Clock
        : tahap === 'DITAWARI'
          ? Gift
          : tahap === 'DITERIMA'
            ? CheckCircle
            : tahap === 'MUNDUR'
              ? ArrowUUpLeft
              : XCircle;
  return <Ikon aria-hidden size={14} weight="bold" />;
}
