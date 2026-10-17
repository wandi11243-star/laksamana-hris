export interface Posisi {
  lat: number;
  lng: number;
  akurasi: number;
}

/** A GPS fix with its capture time (Date.now() ms at the best reading). */
export interface PosisiFix extends Posisi {
  diambilPada: number;
}

/** Thrown when the step-1 fix is older than 60 s at send time (A14). */
export class FixBasiError extends Error {
  constructor() {
    super('Lokasi sudah kedaluwarsa. Ambil ulang lokasi.');
    this.name = 'FixBasiError';
  }
}

/** A fix is sendable only while it is at most 60 s old (A14). */
export function fixBasi(fix: PosisiFix, kini: number = Date.now()): boolean {
  return kini - fix.diambilPada > 60_000;
}

// One GPS fix per punch (high accuracy, 10 s timeout). No mock signal is
// ever sent; the server treats a missing field as false.
export function ambilPosisi(): Promise<PosisiFix> {
  return new Promise((selesai, gagal) => {
    if (!('geolocation' in navigator)) {
      gagal(new Error('Peramban ini tidak mendukung lokasi.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => selesai({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: Math.round(p.coords.accuracy), diambilPada: Date.now() }),
      () => gagal(new Error('Lokasi tidak didapat. Nyalakan GPS dan beri izin lokasi.')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}

function galatLokasi(e: GeolocationPositionError): Error {
  if (e.code === e.PERMISSION_DENIED) {
    return new Error('Izin lokasi ditolak. Izinkan lokasi di pengaturan peramban lalu coba lagi.');
  }
  if (e.code === e.TIMEOUT) {
    return new Error('Lokasi tidak didapat dalam 15 detik. Pindah ke tempat terbuka lalu coba lagi.');
  }
  return new Error('Lokasi tidak didapat. Nyalakan GPS dan beri izin lokasi.');
}

// Best-fix watch (A13): follow watchPosition for at most 15 s, keep the
// reading with the smallest accuracy, stop early once it reaches 20 m.
// What the crew sees on step 1 is exactly what gets sent (A14).
export function ambilPosisiTerbaik(batasMs: number = 15_000): Promise<PosisiFix> {
  return new Promise((selesai, gagal) => {
    if (!('geolocation' in navigator)) {
      gagal(new Error('Peramban ini tidak mendukung lokasi.'));
      return;
    }
    let terbaik: PosisiFix | null = null;
    let sudah = false;
    let id = 0;
    const akhiri = (hasil: () => void) => {
      if (sudah) return;
      sudah = true;
      navigator.geolocation.clearWatch(id);
      hasil();
    };
    id = navigator.geolocation.watchPosition(
      (p) => {
        const baca: PosisiFix = {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          akurasi: Math.round(p.coords.accuracy),
          diambilPada: Date.now(),
        };
        if (!terbaik || baca.akurasi < terbaik.akurasi) terbaik = baca;
        if (baca.akurasi <= 20) akhiri(() => selesai(baca));
      },
      (e) => {
        // A denied permission fails at once; other errors still resolve
        // with whatever fix arrived before the deadline.
        if (e.code === e.PERMISSION_DENIED) {
          akhiri(() => gagal(galatLokasi(e)));
          return;
        }
        if (!terbaik) akhiri(() => gagal(galatLokasi(e)));
      },
      { enableHighAccuracy: true, timeout: batasMs, maximumAge: 0 },
    );
    window.setTimeout(() => {
      akhiri(() => {
        if (terbaik) selesai(terbaik);
        else gagal(new Error('Lokasi tidak didapat dalam 15 detik. Pindah ke tempat terbuka lalu coba lagi.'));
      });
    }, batasMs);
  });
}

/** iPhone web clips run standalone; anywhere else punching stays locked. */
export function terkunciAbsen(): boolean {
  const iphone = /iPhone/i.test(navigator.userAgent);
  if (!iphone) return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return false;
  return (navigator as Navigator & { standalone?: boolean }).standalone !== true;
}
