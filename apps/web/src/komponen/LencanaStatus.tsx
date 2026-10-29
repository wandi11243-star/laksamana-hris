import type { StatusKetukan, StatusPengajuan } from '@laksamana/api';
import { CheckCircle, Clock, Prohibit, XCircle } from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';

// Status pills use dark-on-tint pairs from the palette (AA-safe); labels
// stay in Indonesian exactly as the crew knows them.
export function LencanaStatus({ status, konteks }: { status: StatusKetukan | StatusPengajuan | string; konteks?: 'pengajuan' }) {
  const Ikon = status === 'DISETUJUI' || status === 'VALID'
    ? CheckCircle
    : status === 'DITOLAK'
      ? XCircle
      : status === 'DIBATALKAN'
        ? Prohibit
        : Clock;
  const varian =
    status === 'VALID' || status === 'DISETUJUI'
      ? 'sukses'
      : status === 'DITOLAK' || status === 'DIBATALKAN'
        ? 'tolak'
        : status === 'MENUNGGU_HRD'
          ? 'tunggu'
        : status === 'APPLYING'
          ? 'tunggu'
          : 'tunggu';
  const label =
    status === 'VALID'
      ? 'Tercatat'
      : status === 'MENUNGGU'
        ? konteks === 'pengajuan' ? 'Menunggu Kepala Divisi' : 'Menunggu'
        : status === 'DITOLAK'
          ? 'Ditolak'
          : status === 'MENUNGGU_HRD'
            ? konteks === 'pengajuan' ? 'Menunggu HR' : 'Menunggu HRD'
            : status === 'DIPROSES'
              ? 'Diproses'
              : status === 'DISETUJUI'
                ? 'Disetujui'
                : status === 'DIBATALKAN'
                  ? 'Dibatalkan'
          : status === 'APPLYING'
            ? 'Sedang diterapkan'
                  : status;
  return <Badge variant={status === 'DIBATALKAN' ? 'netral' : varian}><Ikon size={16} weight="fill" aria-hidden />{label}</Badge>;
}
