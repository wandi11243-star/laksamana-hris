import type { StatusKetukan, StatusPengajuan } from '@laksamana/api';

// Status badge: VALID green, MENUNGGU amber, DITOLAK red. Never brand gold.
export function LencanaStatus({ status }: { status: StatusKetukan | StatusPengajuan | string }) {
  const kelas =
    status === 'VALID' || status === 'DISETUJUI'
      ? 'bg-valid text-white'
      : status === 'DITOLAK'
        ? 'bg-ditolak text-white'
        : 'bg-menunggu text-white';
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
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${kelas}`}>{label}</span>;
}
