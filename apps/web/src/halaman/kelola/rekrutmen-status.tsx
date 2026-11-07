import { ArrowUUpLeft, CheckCircle, Clock, FileText, XCircle } from '@phosphor-icons/react';

export const LABEL_STATUS_REKRUTMEN: Record<string, string> = {
  MENUNGGU_HR: 'Menunggu HR',
  MENUNGGU_SETUJU: 'Menunggu persetujuan',
  DIKEMBALIKAN: 'Perlu dilengkapi',
  DISETUJUI: 'Draf lowongan dibuat',
  DITOLAK: 'Tidak disetujui',
  DIBATALKAN: 'Dibatalkan',
  DRAF: 'Draf siap diterbitkan',
  BUKA: 'Lowongan diterbitkan',
  TUTUP: 'Lowongan ditutup',
  BARU: 'Baru masuk',
  DISARING: 'Sudah ditinjau',
  INTERVIEW: 'Tahap wawancara',
  DITAWARI: 'Menunggu jawaban',
  DITERIMA: 'Diterima',
};

export const TINT_STATUS_REKRUTMEN: Record<string, string> = {
  MENUNGGU_HR: 'bg-surface-yellow text-yellow-dark',
  MENUNGGU_SETUJU: 'bg-lilac-light text-ink',
  DIKEMBALIKAN: 'bg-brand-orange-light text-ink',
  DISETUJUI: 'bg-mint-light text-ink',
  DITOLAK: 'bg-brand-red text-coral-dark',
  DIBATALKAN: 'bg-steel-light text-ink',
  DRAF: 'bg-sky-light text-ink',
  BUKA: 'bg-mint-light text-ink',
  TUTUP: 'bg-steel-light text-ink',
};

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
