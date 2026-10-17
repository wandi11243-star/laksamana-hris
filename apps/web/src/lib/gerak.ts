import type { NavigateFunction, NavigateOptions, To } from 'react-router';

// Shared motion helpers (docs/rencana-animasi.md). Pure and UI-free except
// where the browser API itself is the subject; no business logic lives here.

export type ArahPandangan = 'kanan' | 'kiri' | 'pudar' | 'diam';

// Mirror of the --gerak-* tokens in gaya/token.css, for timers that must
// match CSS (sheet exit, loading delay). Update both together.
export const MS_KELUAR_LEMBAR = 220; // = --gerak-sedang (~70% of --gerak-layar)
export const MS_PENGAMAN_LEMBAR = 400;
export const MS_TUNDA_MEMUAT = 300;
export const MS_TUNDA_LENCANA = 80;

export function kurangiGerak(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function dukungPandangan(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof (document as Document & { startViewTransition?: unknown }).startViewTransition === 'function';
}

// Pure tab direction from indices: right tab slides in from the right.
export function arahAntarTab(dari: number, ke: number): ArahPandangan {
  if (ke === dari || dari < 0 || ke < 0) return 'diam';
  return ke > dari ? 'kanan' : 'kiri';
}

// Routes where a view transition proved harmful get listed here and fall
// back to plain navigation. Empty until the visual pass says otherwise.
export const RUTE_TANPA_PANDANGAN: string[] = [];

function ruteDilarang(ke: To | number): boolean {
  if (typeof ke === 'number') return false;
  const path = typeof ke === 'string' ? (ke.split('?')[0] ?? ke) : ke.pathname ?? '';
  return RUTE_TANPA_PANDANGAN.some((r) => path === r || path.startsWith(`${r}/`));
}

type Navigasi = NavigateFunction;

// Directional screen change. Falls back to plain navigation without error
// when View Transitions are unsupported, reduced motion is on, or the route
// is blocklisted. The direction is read by gaya/gerak.css via
// html[data-arah-pandangan].
export function navigasiPandangan(navigasi: Navigasi, ke: To | number, arah: ArahPandangan, opsi?: NavigateOptions): void {
  const jalan = () => {
    if (typeof ke === 'number') navigasi(ke);
    else navigasi(ke, opsi);
  };
  if (arah === 'diam' || kurangiGerak() || ruteDilarang(ke) || !dukungPandangan()) {
    jalan();
    return;
  }
  const doc = document as Document & { startViewTransition: (cb: () => void) => { finished: Promise<void> } };
  document.documentElement.dataset.arahPandangan = arah;
  const bersihkan = () => {
    if (document.documentElement.dataset.arahPandangan === arah) delete document.documentElement.dataset.arahPandangan;
  };
  try {
    const transisi = doc.startViewTransition(jalan);
    transisi.finished.then(bersihkan, bersihkan);
  } catch {
    bersihkan();
    jalan();
  }
}

// Read one motion token at runtime so WAAPI follows token.css.
export function bacaToken(nama: string, ganti: string): string {
  try {
    const v = window.getComputedStyle(document.documentElement).getPropertyValue(nama).trim();
    return v === '' ? ganti : v;
  } catch {
    return ganti;
  }
}

// Vibration pattern per punch status: short tap for VALID, double tap for
// the queue, silence otherwise. Never throws on unsupported browsers.
export function polaGetar(status: string): number | number[] | null {
  if (status === 'VALID') return 15;
  if (status === 'MENUNGGU' || status === 'MENUNGGU_HRD') return [12, 60, 12];
  return null;
}

export function getar(status: string): void {
  try {
    const nav = navigator as Navigator & { vibrate?: (pola: number | number[]) => boolean };
    const pola = polaGetar(status);
    if (pola !== null && typeof nav.vibrate === 'function') nav.vibrate(pola);
  } catch {
    // Vibration unsupported: the visual moment already confirms the punch.
  }
}

// The result card arrives calmly (no scale) for anything but VALID.
export function hasilTenang(status: string): boolean {
  return status !== 'VALID';
}
