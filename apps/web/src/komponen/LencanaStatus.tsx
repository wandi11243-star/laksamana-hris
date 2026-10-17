import type { StatusKetukan, StatusPengajuan } from '@laksamana/api';

// Status pills use dark-on-tint pairs from the palette (AA-safe); labels
// stay in Indonesian exactly as the crew knows them.
export function LencanaStatus({ status }: { status: StatusKetukan | StatusPengajuan | string }) {
  const kelas =
    status === 'VALID' || status === 'DISETUJUI'
      ? 'lencana lencana-sukses'
      : status === 'DITOLAK' || status === 'DIBATALKAN'
        ? 'lencana lencana-tolak'
        : status === 'MENUNGGU_HRD'
          ? 'lencana lencana-info'
          : 'lencana lencana-tunggu';
  const label =
    status === 'VALID'
      ? 'Tercatat'
      : status === 'MENUNGGU'
        ? 'Menunggu'
        : status === 'DITOLAK'
          ? 'Ditolak'
          : status === 'MENUNGGU_HRD'
            ? 'Menunggu HRD'
            : status === 'DISETUJUI'
              ? 'Disetujui'
              : status === 'DIBATALKAN'
                ? 'Dibatalkan'
                : status;
  return <span className={kelas}>{label}</span>;
}
