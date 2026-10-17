import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  arahAntarTab,
  bacaToken,
  dukungPandangan,
  getar,
  hasilTenang,
  kurangiGerak,
  navigasiPandangan,
  polaGetar,
  RUTE_TANPA_PANDANGAN,
} from './gerak';

const deskriptorMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
let mediaMilik = false;

function mediaTandingan(cocok: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => ({ matches: cocok }),
  });
  mediaMilik = true;
}

describe('gerak', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete document.documentElement.dataset.arahPandangan;
    Object.defineProperty(document, 'startViewTransition', { configurable: true, writable: true, value: undefined });
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: undefined });
    if (mediaMilik) {
      mediaMilik = false;
      if (deskriptorMatchMedia) Object.defineProperty(window, 'matchMedia', deskriptorMatchMedia);
      else delete (window as unknown as Record<string, unknown>).matchMedia;
    }
  });

  it('arah tab murni dari indeks', () => {
    expect(arahAntarTab(0, 2)).toBe('kanan');
    expect(arahAntarTab(3, 1)).toBe('kiri');
    expect(arahAntarTab(1, 1)).toBe('diam');
    expect(arahAntarTab(-1, 2)).toBe('diam');
  });

  it('tanpa startViewTransition kembali ke navigasi biasa', () => {
    expect(dukungPandangan()).toBe(false);
    const navigasi = vi.fn();
    navigasiPandangan(navigasi, '/absen', 'kanan');
    expect(navigasi).toHaveBeenCalledTimes(1);
    expect(navigasi).toHaveBeenCalledWith('/absen', undefined);
    expect(document.documentElement.dataset.arahPandangan).toBeUndefined();
  });

  it('dengan startViewTransition membungkus navigasi dan membersihkan arah', async () => {
    const kotak: { jalan: (() => void) | null } = { jalan: null };
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: (cb: () => void) => {
        kotak.jalan = cb;
        return { finished: Promise.resolve() };
      },
    });
    expect(dukungPandangan()).toBe(true);
    const navigasi = vi.fn();
    navigasiPandangan(navigasi, '/absen', 'kanan');
    expect(document.documentElement.dataset.arahPandangan).toBe('kanan');
    expect(navigasi).not.toHaveBeenCalled();
    kotak.jalan?.();
    expect(navigasi).toHaveBeenCalledWith('/absen', undefined);
    await Promise.resolve();
    expect(document.documentElement.dataset.arahPandangan).toBeUndefined();
  });

  it('reduced motion melewati startViewTransition', () => {
    mediaTandingan(true);
    expect(kurangiGerak()).toBe(true);
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: vi.fn(() => ({ finished: Promise.resolve() })),
    });
    const navigasi = vi.fn();
    navigasiPandangan(navigasi, '/absen', 'kanan');
    expect(navigasi).toHaveBeenCalledTimes(1);
    expect(document.documentElement.dataset.arahPandangan).toBeUndefined();
  });

  it('blokir rute kosong secara bawaan', () => {
    expect(RUTE_TANPA_PANDANGAN).toEqual([]);
  });

  it('bacaToken membaca token dan kembali ke ganti', () => {
    document.documentElement.style.setProperty('--uji-token', '  33ms ');
    expect(bacaToken('--uji-token', '9ms')).toBe('33ms');
    expect(bacaToken('--token-tak-ada', '9ms')).toBe('9ms');
    document.documentElement.style.removeProperty('--uji-token');
  });

  it('pola getar per status', () => {
    expect(polaGetar('VALID')).toBe(15);
    expect(polaGetar('MENUNGGU')).toEqual([12, 60, 12]);
    expect(polaGetar('MENUNGGU_HRD')).toEqual([12, 60, 12]);
    expect(polaGetar('DITOLAK')).toBeNull();
    expect(hasilTenang('VALID')).toBe(false);
    expect(hasilTenang('MENUNGGU')).toBe(true);
  });

  it('getar hanya VALID dan aman tanpa dukungan', () => {
    const getarMock = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: getarMock });
    getar('VALID');
    expect(getarMock).toHaveBeenCalledWith(15);
    getarMock.mockClear();
    getar('DITOLAK');
    expect(getarMock).not.toHaveBeenCalled();
    getar('MENUNGGU');
    expect(getarMock).toHaveBeenCalledWith([12, 60, 12]);
  });

  it('getar tidak melempar bila API hilang atau gagal', () => {
    expect(() => getar('VALID')).not.toThrow();
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: () => {
        throw new Error('tak didukung');
      },
    });
    expect(() => getar('VALID')).not.toThrow();
  });
});
