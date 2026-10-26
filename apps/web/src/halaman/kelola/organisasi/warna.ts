// Person card identity shared by the canvas, the phone tree and the panels:
// initials (no photos exist in the API, so none is invented) and a pastel
// picked by Divisi id (hash of the name when no id is known) so one
// Divisi keeps one tint everywhere and neighbours rarely collide.
// Dark ink text passes AA on every pair (DESIGN.md).
const WARNA = [
  'bg-yellow-light',
  'bg-coral-light',
  'bg-teal-light',
  'bg-rose-light',
  'bg-brand-orange-light',
  'bg-surface-pricing',
  'bg-sky-light',
  'bg-mint-light',
  'bg-lilac-light',
  'bg-sand-light',
  'bg-lime-light',
  'bg-steel-light',
];

export function tintDivisi(divisi: string | null, indeks?: number | null): string {
  if (indeks != null && Number.isFinite(indeks)) return WARNA[((indeks % WARNA.length) + WARNA.length) % WARNA.length] ?? WARNA[0]!;
  const s = divisi ?? '';
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 997;
  return WARNA[h % WARNA.length] ?? WARNA[0]!;
}

export function inisial(nama: string): string {
  const bagian = nama.trim().split(/\s+/);
  const awal = bagian[0]?.[0] ?? '';
  const akhir = bagian.length > 1 ? (bagian[bagian.length - 1]?.[0] ?? '') : '';
  return `${awal}${akhir}`.toUpperCase() || '?';
}
