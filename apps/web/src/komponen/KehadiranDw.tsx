import type { DwAbsenRingkas } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { jamAbsenDw, labelHadirDw } from '../lib/dw';

/** Hadir / Telat / Tidak hadir / Belum, as the DW sees it on their own screens. */
export function LencanaHadirSaya({ hadir, tegas = false }: { hadir: string | undefined; tegas?: boolean }) {
  const v = hadir ?? '';
  // `tegas`: a solid fill so the outcome reads at a glance in the history list.
  const isi = v === 'ALFA' ? 'bg-coral-dark text-on-dark' : v === 'TELAT' ? 'bg-gold-deep text-on-dark' : v === '' ? '' : 'bg-moss-dark text-on-dark';
  return (
    <Badge variant={v === 'ALFA' ? 'tolak' : v === 'TELAT' ? 'tunggu' : v === '' ? 'netral' : 'sukses'} className={tegas ? isi : undefined}>
      {labelHadirDw(v)}
    </Badge>
  );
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
