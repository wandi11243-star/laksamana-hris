import type { LevelPermintaan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';

/** Job levels of a manpower request, in the order they are offered. */
export const LEVEL_REKRUTMEN: ReadonlyArray<{
  kode: LevelPermintaan;
  label: string;
  /** Target used until the admin changes it in Pengaturan. */
  targetAwal: number;
}> = [
  { kode: 'CREW', label: 'Crew', targetAwal: 14 },
  { kode: 'STAFF', label: 'Staff', targetAwal: 21 },
  { kode: 'LEAD', label: 'Lead', targetAwal: 30 },
  { kode: 'MANAGER', label: 'Manager', targetAwal: 45 },
];

export function labelLevel(kode: string | null | undefined): string | null {
  return LEVEL_REKRUTMEN.find((l) => l.kode === kode)?.label ?? null;
}

/** The urgent flag as a badge; renders nothing for a normal request. */
export function LencanaMendesak({ mendesak }: { mendesak?: boolean }) {
  return mendesak ? <Badge variant="tolak">Mendesak</Badge> : null;
}
