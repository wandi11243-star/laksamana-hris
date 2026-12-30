import { klien } from './api';
import { useHalaman } from './halaman';
import { useQueryAman } from './query-aman';

// One screen page of a server list: filters and page travel in the request,
// the previous page stays on screen while the next one loads.
export function useDaftarHalaman<T, M extends { total: number } = { total: number }>(
  kunci: string[],
  jalur: string,
  saring: Record<string, string> = {},
) {
  const hal = useHalaman();
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(saring)) if (v !== '') p.set(k, v);
  p.set('page', String(hal.halaman));
  p.set('per_page', String(hal.per));
  const q = useQueryAman([...kunci, p.toString()], () => klien.halaman<T[], M>(`${jalur}?${p.toString()}`), { tahanData: true });
  return { hal, q, baris: q.data?.data ?? [], total: q.data?.meta.total ?? 0 };
}
