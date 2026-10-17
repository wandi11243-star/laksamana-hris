import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KUNCI_MANIFES } from './dep';
import { useDataAplikasi } from './hook';
import { buatDep, buatSimpanSemu, isiCache, manifesSemu, responsByte } from './semu';

describe('useDataAplikasi', () => {
  it('siap langsung bila cache lengkap', async () => {
    const m = await manifesSemu();
    const dep = buatDep({
      ambil: (async () => new Response(JSON.stringify(m), { status: 200 })) as unknown as typeof fetch,
    });
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const { result } = renderHook(() => useDataAplikasi(dep));
    await waitFor(() => expect(result.current.status).toBe('siap'));
    expect(result.current.revAktif).toBe(m.rev);
    expect(result.current.pembaruan).toBe(false);
  });

  it('perlu-unduh bila cache kosong lalu siap setelah unduh', async () => {
    const m = await manifesSemu();
    const dep = buatDep({
      ambil: (async (url: string) => {
        if (url === '/data-manifest.json') return new Response(JSON.stringify(m), { status: 200 });
        if (url === '/ort/m.mjs') return responsByte(new Uint8Array([1, 2, 3, 4]));
        return responsByte(new Uint8Array([5, 6, 7, 8, 9]));
      }) as unknown as typeof fetch,
      gudang: { persist: async () => true, estimate: async () => ({ quota: 500_000_000, usage: 1_000 }) } as StorageManager,
    });
    const { result } = renderHook(() => useDataAplikasi(dep));
    await waitFor(() => expect(result.current.status).toBe('perlu-unduh'));
    expect(result.current.totalByte).toBe(9);
    await act(async () => {
      await result.current.unduh();
    });
    expect(result.current.status).toBe('siap');
    expect(result.current.selesaiByte).toBe(9);
  });

  it('gagal offline dengan jenis offline', async () => {
    const dep = buatDep({
      ambil: vi.fn(async () => {
        throw new TypeError('putus');
      }) as unknown as typeof fetch,
      daring: () => false,
    });
    const { result } = renderHook(() => useDataAplikasi(dep));
    await waitFor(() => expect(result.current.status).toBe('gagal'));
    expect(result.current.jenisGalat).toBe('offline');
  });

  it('siap dari salinan workbox lama tanpa mengunduh', async () => {
    const m = await manifesSemu();
    const ambil = vi.fn(async () => new Response(JSON.stringify(m), { status: 200 }));
    const dep = buatDep({ ambil: ambil as unknown as typeof fetch });
    const lama = await dep.cache!.open('workbox-precache-v2-x');
    await lama.put('/ort/m.mjs?__WB_REVISION__=1', responsByte(new Uint8Array([1, 2, 3, 4])));
    await lama.put('/ort/m.wasm?__WB_REVISION__=2', responsByte(new Uint8Array([5, 6, 7, 8, 9])));
    const { result } = renderHook(() => useDataAplikasi(dep));
    await waitFor(() => expect(result.current.status).toBe('siap'));
    expect(ambil).toHaveBeenCalledTimes(1);
  });

  it('menandai pembaruan bila rev lama yang lengkap', async () => {
    const lama = await manifesSemu();
    const baru = { ...lama, rev: 'revbaru123456' };
    const dep = buatDep({
      ambil: (async () => new Response(JSON.stringify(baru), { status: 200 })) as unknown as typeof fetch,
      simpan: buatSimpanSemu({ [KUNCI_MANIFES]: JSON.stringify(baru) }),
    });
    const { simpanLolos } = await import('./manifes');
    simpanLolos(lama, dep);
    await isiCache(dep, 'hris-data-r' + lama.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + lama.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const { result } = renderHook(() => useDataAplikasi(dep));
    await waitFor(() => expect(result.current.status).toBe('siap'));
    expect(result.current.pembaruan).toBe(true);
    expect(result.current.revAktif).toBe(lama.rev);
  });
});
