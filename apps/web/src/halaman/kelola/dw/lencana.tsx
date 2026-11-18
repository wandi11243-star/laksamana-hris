import type { DwAjuan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { RincianAbsenDw } from '../../../komponen/KehadiranDw';
import { HADIR_DW, STATUS_DW, labelSumberHadir } from '../../../lib/dw';

const WARNA: Record<string, 'sukses' | 'tunggu' | 'tolak' | 'info' | 'netral'> = {
  MENUNGGU: 'tunggu', DISETUJUI: 'info', DITOLAK: 'tolak', BATAL: 'netral', KEDALUWARSA: 'netral',
};

export function StatusDw({ status }: { status: string }) {
  // "Lewat tanggal" gets its own tint so it never reads like a plain cancel.
  return <Badge variant={WARNA[status] ?? 'netral'} className={status === 'KEDALUWARSA' ? 'bg-sand-light text-ink' : undefined}>{STATUS_DW[status] ?? status}</Badge>;
}

/** Empty = not confirmed yet; it still counts as paid, so it never reads as absent. */
export function HadirDwLencana({ hadir }: { hadir: string }) {
  if (hadir === '') return <Badge variant="netral">Belum dikonfirmasi</Badge>;
  return <Badge variant={hadir === 'ALFA' ? 'tolak' : hadir === 'TELAT' ? 'tunggu' : 'sukses'}>{HADIR_DW[hadir] ?? hadir}</Badge>;
}

/** Source of the attendance value, punch times and the forgotten clock-out flag. Silent for rows nobody touched. */
export function SumberHadirDw({ a }: { a: Pick<DwAjuan, 'hadir_sumber' | 'absen'> }) {
  const sumber = labelSumberHadir(a.hadir_sumber, a.absen);
  if (sumber === '' && !a.absen) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
      {sumber !== '' && <span className={a.hadir_sumber === 'MANUAL' ? 'font-medium text-ink' : undefined}>{sumber}</span>}
      <RincianAbsenDw absen={a.absen} />
    </span>
  );
}
