import { describe, expect, it, vi } from 'vitest';
import { simpanLolos } from './manifes';
import { periksaKesiapan } from './siap';
import { buatDep, isiCache, manifesSemu } from './semu';

describe('periksaKesiapan', () => {
  it('siap tanpa pembaruan bila rev baru lengkap', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    expect(await periksaKesiapan(m, dep)).toEqual({ siap: true, revAktif: m.rev, pembaruan: false });
  });

  it('tetap siap dengan pembaruan bila rev lama yang lengkap', async () => {
    const lama = await manifesSemu();
    const dep = buatDep();
    simpanLolos(lama, dep);
    await isiCache(dep, 'hris-data-r' + lama.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + lama.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const baru = { ...lama, rev: 'zzz999' };
    expect(await periksaKesiapan(baru, dep)).toEqual({ siap: true, revAktif: lama.rev, pembaruan: true });
  });

  it('tidak siap bila tidak ada cache lengkap', async () => {
    const m = await manifesSemu();
    expect(await periksaKesiapan(m, buatDep())).toEqual({ siap: false, revAktif: null, pembaruan: false });
  });

  it('pemeriksaan cepat untuk gate memakai lolos tersimpan saat manifes segar gagal', async () => {
    const { pemeriksaanCepat } = await import('./siap');
    const lama = await manifesSemu();
    const dep = buatDep({
      ambil: vi.fn(async () => {
        throw new TypeError('putus');
      }) as unknown as typeof fetch,
      daring: () => false,
    });
    simpanLolos(lama, dep);
    await isiCache(dep, 'hris-data-r' + lama.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + lama.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const hasil = await pemeriksaanCepat(dep);
    expect(hasil.siap).toBe(true);
  });
});
