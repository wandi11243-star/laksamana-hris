import { Badge } from '@/komponen/ui/badge';
import { HADIR_DW, STATUS_DW } from '../../../lib/dw';

const WARNA: Record<string, 'sukses' | 'tunggu' | 'tolak' | 'netral'> = {
  MENUNGGU: 'tunggu', DISETUJUI: 'sukses', DITOLAK: 'tolak', BATAL: 'netral', KEDALUWARSA: 'netral',
};

export function StatusDw({ status }: { status: string }) {
  return <Badge variant={WARNA[status] ?? 'netral'}>{STATUS_DW[status] ?? status}</Badge>;
}

/** Empty = not confirmed yet; it still counts as paid, so it never reads as absent. */
export function HadirDwLencana({ hadir }: { hadir: string }) {
  if (hadir === '') return <Badge variant="netral">Belum dikonfirmasi</Badge>;
  return <Badge variant={hadir === 'ALFA' ? 'tolak' : hadir === 'TELAT' ? 'tunggu' : 'sukses'}>{HADIR_DW[hadir] ?? hadir}</Badge>;
}
