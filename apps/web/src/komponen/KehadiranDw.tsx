import type { DwAbsenRingkas } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { jamAbsenDw, labelHadirDw } from '../lib/dw';

/** Hadir / Telat / Tidak hadir / Belum, as the DW sees it on their own screens. */
export function LencanaHadirSaya({ hadir }: { hadir: string | undefined }) {
  const v = hadir ?? '';
  return <Badge variant={v === 'ALFA' ? 'tolak' : v === 'TELAT' ? 'tunggu' : v === '' ? 'netral' : 'sukses'}>{labelHadirDw(v)}</Badge>;
}

/** Punch times plus the "Lupa absen pulang" flag; nothing when the DW never punched. */
export function RincianAbsenDw({ absen }: { absen: Pick<DwAbsenRingkas, 'masuk' | 'pulang'> & { lupa_pulang?: boolean } | null | undefined }) {
  const jam = jamAbsenDw(absen);
  if (jam === '') return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate">
      <span className="tabular-nums">{jam}</span>
      {absen?.lupa_pulang && <Badge variant="tunggu">Lupa absen pulang</Badge>}
    </span>
  );
}
