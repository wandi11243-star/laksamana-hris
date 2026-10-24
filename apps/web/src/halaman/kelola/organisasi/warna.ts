// Person card identity shared by the canvas, the phone tree and the panels:
// initials (no photos exist in the API, so none is invented) and a pastel
// hashed from the Divisi name so one Divisi keeps one tint everywhere.
// Dark ink text passes AA on every pair (DESIGN.md).
const WARNA = [
  'bg-yellow-light',
  'bg-coral-light',
  'bg-teal-light',
  'bg-rose-light',
  'bg-brand-orange-light',
  'bg-surface-pricing',
];

export function tintDivisi(divisi: string | null): string {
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
