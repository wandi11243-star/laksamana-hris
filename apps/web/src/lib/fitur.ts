// Capability checks (no browser version floor): each missing capability
// gets its own message on screen.
export interface Fitur {
  kamera: boolean;
  wasm: boolean;
  lokasi: boolean;
}

export function cekFitur(): Fitur {
  return {
    kamera: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    wasm: typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function',
    lokasi: 'geolocation' in navigator,
  };
}

export function pesanFitur(f: Fitur): string[] {
  const out: string[] = [];
  if (!f.kamera) out.push('Peramban ini tidak mendukung kamera. Buka di Chrome atau Safari terbaru untuk absen.');
  if (!f.wasm) out.push('Peramban ini tidak mendukung WebAssembly. Buka di Chrome atau Safari terbaru untuk daftar wajah.');
  if (!f.lokasi) out.push('Peramban ini tidak mendukung lokasi. Nyalakan izin lokasi untuk absen.');
  return out;
}
