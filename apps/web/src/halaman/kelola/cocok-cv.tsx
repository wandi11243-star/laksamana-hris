import { Badge } from '@/komponen/ui/badge';

export function varianCocok(persen: number): 'sukses' | 'tunggu' | 'netral' {
  if (persen >= 70) return 'sukses';
  if (persen >= 40) return 'tunggu';
  return 'netral';
}

/** How many of the vacancy criteria the CV text mentions. Hidden when there is nothing to compare. */
export function LencanaCocok({ persen }: { persen?: number | null }) {
  if (persen === null || persen === undefined) return null;
  return (
    <Badge variant={varianCocok(persen)} title="Kriteria lowongan yang terlihat di CV">
      Cocok {persen}%
    </Badge>
  );
}
