// Parse a pasted Google Maps link or plain coordinates into lat/lng (P4).
// Accepted shapes: @lat,lng (with optional zoom suffix), q=lat,lng,
// ll=lat,lng, and plain "lat, lng". Anything else returns null so the
// form can ask for a clearer paste. Only dotted decimals are read.

export interface Koordinat {
  lat: number;
  lng: number;
}

const ANGKA = '-?\\d+(?:\\.\\d+)?';

function kunci(lat: number, lng: number): Koordinat | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function uraiKoordinat(teks: string): Koordinat | null {
  const t = teks.trim();
  if (t === '') return null;
  const at = new RegExp(`@(${ANGKA}),\\s*(${ANGKA})`).exec(t);
  if (at) {
    const hasil = kunci(Number(at[1]), Number(at[2]));
    if (hasil) return hasil;
  }
  const q = new RegExp(`[?&]?(?:q|ll)=(${ANGKA}),\\s*(${ANGKA})`).exec(t);
  if (q) {
    const hasil = kunci(Number(q[1]), Number(q[2]));
    if (hasil) return hasil;
  }
  const biasa = new RegExp(`^(${ANGKA})\\s*,\\s*(${ANGKA})$`).exec(t);
  if (biasa) return kunci(Number(biasa[1]), Number(biasa[2]));
  return null;
}
