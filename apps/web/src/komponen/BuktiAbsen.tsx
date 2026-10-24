import { humanCuriga, type LokasiAbsen, type QueueItem } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Peta } from './Peta';

// Evidence for one queued punch (face verdict, lateness and suspicion
// flags, the mini map), shared by the Kelola inbox and its tests.

/** Face verdict per punch so HR never approves a stranger blind. */
export function teksWajah(item: QueueItem): string {
  if (item.skor_wajah === null || item.skor_wajah === undefined) return 'Wajah: belum diperiksa';
  return `Wajah: ${item.wajah_ok ? 'cocok' : 'tidak cocok'} (${item.skor_wajah.toFixed(4)})`;
}

// "1 j 20 mnt" for 80, "8 j" for 480, "20 mnt" for 20.
export function formatKurang(menit: number): string {
  const m = Math.max(0, Math.round(menit));
  if (m < 60) return `${m} mnt`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} j` : `${h} j ${r} mnt`;
}

/** Lateness, early leave, and suspicion flags: text first, never color-only. */
export function TandaKetukan({ item }: { item: QueueItem }) {
  const telat = Math.round(item.telat_menit ?? 0);
  const curiga = humanCuriga(item.curiga);
  if (telat <= 0 && item.pulang_awal !== true && curiga === '') return null;
  return (
    <p className="mt-1 flex flex-wrap gap-1">
      {telat > 0 && <Badge variant="tunggu">Telat {telat} mnt</Badge>}
      {item.pulang_awal === true && <Badge variant="info">Pulang awal (kurang {formatKurang(item.kurang_menit ?? 0)})</Badge>}
      {curiga !== '' && <Badge variant="info" className="whitespace-normal">Curiga: {curiga}</Badge>}
    </p>
  );
}

// Nearest active site by straight-line distance (the server skips 0,0
// placeholder sites the same way).
function lokasiTerdekat(lat: number, lng: number, daftar: LokasiAbsen[]): LokasiAbsen | null {
  const keRad = (d: number) => (d * Math.PI) / 180;
  let hasil: { lokasi: LokasiAbsen; jarak: number } | null = null;
  for (const l of daftar) {
    if (!l.aktif || (l.lat === 0 && l.lng === 0)) continue;
    const dLat = keRad(l.lat - lat);
    const dLng = keRad(l.lng - lng);
    const h =
      Math.sin(dLat / 2) ** 2 + Math.cos(keRad(lat)) * Math.cos(keRad(l.lat)) * Math.sin(dLng / 2) ** 2;
    const jarak = 2 * 6371000 * Math.asin(Math.sqrt(h));
    if (!hasil || jarak < hasil.jarak) hasil = { lokasi: l, jarak };
  }
  return hasil?.lokasi ?? null;
}

// Small map for LUAR_AREA rows (P5): the punch point, its accuracy ring,
// and the nearest site radius. Hidden when the punch carries no fix.
export function PetaAntrean({ item, daftar }: { item: QueueItem; daftar: LokasiAbsen[] | undefined }) {
  const lat = item.lat ?? 0;
  const lng = item.lng ?? 0;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  const langsung = (daftar ?? []).find((l) => l.id === item.lokasi_id) ?? null;
  const dekat = langsung ?? lokasiTerdekat(lat, lng, daftar ?? []);
  return (
    <Peta
      saya={{ lat, lng, akurasi: item.akurasi_m ?? 0 }}
      lingkaran={dekat ? [{ lat: dekat.lat, lng: dekat.lng, radius: dekat.radius, label: dekat.nama }] : []}
      kelasTinggi="h-48"
      label="Peta titik absen"
    />
  );
}
