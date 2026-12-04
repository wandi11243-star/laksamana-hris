import { lazy, useSyncExternalStore, type ComponentType } from 'react';

// Route screens load on demand. The router keeps the old screen up while the
// next one downloads, so the count below is what tells komponen/Proses that a
// page change is still under way.

let tertunda = 0;
const pendengar = new Set<() => void>();

function ubah(selisih: number) {
  tertunda += selisih;
  pendengar.forEach((beri) => beri());
}

function langganan(beri: () => void) {
  pendengar.add(beri);
  return () => pendengar.delete(beri);
}

export function useHalamanDimuat(): boolean {
  return useSyncExternalStore(langganan, () => tertunda > 0);
}

export function halaman<P extends object>(muat: () => Promise<ComponentType<P>>) {
  return lazy(async () => {
    ubah(1);
    try {
      return { default: await muat() };
    } finally {
      ubah(-1);
    }
  });
}
