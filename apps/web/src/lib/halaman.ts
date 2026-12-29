import { useState } from 'react';
import { useSearchParams } from 'react-router';

export const PILIHAN_PER = [10, 20, 50, 100];
export const PER_BAWAAN = 20;

export interface AturHalaman {
  halaman: number;
  per: number;
  ubah: (halaman: number) => void;
  ubahPer: (per: number) => void;
}

export const jumlahHalaman = (total: number, per: number) => Math.max(1, Math.ceil(total / per));

// Rows of one page. A page past the end shows the last one, so a row removed
// or a narrower filter never leaves an empty screen.
export function potong<T>(baris: T[], halaman: number, per: number): T[] {
  const aktif = Math.min(halaman, jumlahHalaman(baris.length, per));
  return baris.slice((aktif - 1) * per, aktif * per);
}

// Page and page size of a list screen live in the URL, so Back, reload and a
// shared link land on the same rows. Call `keAwal` when a filter changes.
export function useHalaman(): AturHalaman & { keAwal: () => void } {
  const [params, setParams] = useSearchParams();
  const perUrl = Number(params.get('per'));
  const per = PILIHAN_PER.includes(perUrl) ? perUrl : PER_BAWAAN;
  const halaman = Math.max(1, Math.floor(Number(params.get('halaman'))) || 1);

  const tulis = (h: number, p: number, ganti: boolean) =>
    setParams(
      (lama) => {
        const baru = new URLSearchParams(lama);
        if (h <= 1) baru.delete('halaman');
        else baru.set('halaman', String(h));
        if (p === PER_BAWAAN) baru.delete('per');
        else baru.set('per', String(p));
        return baru;
      },
      { replace: ganti },
    );

  return {
    halaman,
    per,
    ubah: (h) => tulis(h, per, false),
    ubahPer: (p) => tulis(1, p, false),
    keAwal: () => {
      if (halaman !== 1) tulis(1, per, true);
    },
  };
}

// Entry tables (drafts, bulk fills) keep every row in memory because saving
// and totals cover all of them; only the rows on screen are paged.
export function useHalamanLokal<T>(baris: T[], saring = '') {
  const [halaman, setHalaman] = useState(1);
  const [per, setPer] = useState(PER_BAWAAN);
  // Adjusted during render, so a changed filter never flashes a later page.
  const [saringLama, setSaringLama] = useState(saring);
  if (saringLama !== saring) {
    setSaringLama(saring);
    setHalaman(1);
  }
  const aktif = Math.min(halaman, jumlahHalaman(baris.length, per));
  return {
    tampil: potong(baris, aktif, per),
    halaman: aktif,
    per,
    total: baris.length,
    ubah: setHalaman,
    ubahPer: (p: number) => {
      setPer(p);
      setHalaman(1);
    },
    keAwal: () => setHalaman(1),
  };
}
