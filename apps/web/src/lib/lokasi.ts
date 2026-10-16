export interface Posisi {
  lat: number;
  lng: number;
  akurasi: number;
}

// One GPS fix per punch (high accuracy, 10 s timeout). No mock signal is
// ever sent; the server treats a missing field as false.
export function ambilPosisi(): Promise<Posisi> {
  return new Promise((selesai, gagal) => {
    if (!('geolocation' in navigator)) {
      gagal(new Error('Peramban ini tidak mendukung lokasi.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => selesai({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: Math.round(p.coords.accuracy) }),
      () => gagal(new Error('Lokasi tidak didapat. Nyalakan GPS dan beri izin lokasi.')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}

/** iPhone web clips run standalone; anywhere else punching stays locked. */
export function terkunciAbsen(): boolean {
  const iphone = /iPhone/i.test(navigator.userAgent);
  if (!iphone) return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return false;
  return (navigator as Navigator & { standalone?: boolean }).standalone !== true;
}
