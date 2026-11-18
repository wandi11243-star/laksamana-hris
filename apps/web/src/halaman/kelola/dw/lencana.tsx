import { Badge } from '@/komponen/ui/badge';
import { HADIR_DW, STATUS_DW } from '../../../lib/dw';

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
