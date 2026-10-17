import { describe, expect, it } from 'vitest';
import { gantiVersi, salinDariWorkboxLama, siapkanPenyimpanan } from './migrasi';
import { buatDep, isiCache, manifesSemu, responsByte } from './semu';

describe('salinDariWorkboxLama', () => {
  it('menyalin berkas workbox berquery __WB_REVISION__ lalu terverifikasi', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    const lama = await dep.cache!.open('workbox-precache-v2-contoh');
    await lama.put('/ort/m.mjs?__WB_REVISION__=lama1', responsByte(new Uint8Array([1, 2, 3, 4])));
    await lama.put('/ort/m.wasm?__WB_REVISION__=lama2', responsByte(new Uint8Array([5, 6, 7, 8, 9])));
    const hasil = await salinDariWorkboxLama(m, dep);
    expect(hasil.disalin.sort()).toEqual(['/ort/m.mjs', '/ort/m.wasm']);
    const baru = await dep.cache!.open('hris-data-r' + m.rev);
    expect((await (await baru.match('/ort/m.wasm'))!.blob()).size).toBe(5);
  });

  it('melewati isi workbox yang sha-nya tidak cocok', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    const lama = await dep.cache!.open('workbox-precache-v2-contoh');
    await lama.put('/ort/m.mjs?__WB_REVISION__=lama1', responsByte(new Uint8Array([0, 0, 0, 0])));
    const hasil = await salinDariWorkboxLama(m, dep);
    expect(hasil.disalin).toEqual([]);
    const baru = await dep.cache!.open('hris-data-r' + m.rev);
    expect(await baru.match('/ort/m.mjs')).toBeUndefined();
  });
});

describe('salinDariWorkboxLama dari cache penyelamat SW', () => {
  it('memakai hris-data-migrasi lalu menghapusnya', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    // What sw-data.js leaves after rescuing the old precache at install.
    await isiCache(dep, 'hris-data-migrasi', '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-migrasi', '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const hasil = await salinDariWorkboxLama(m, dep);
    expect(hasil.disalin.sort()).toEqual(['/ort/m.mjs', '/ort/m.wasm']);
    expect(await dep.cache!.has('hris-data-migrasi')).toBe(false);
  });

  it('menghapus cache penyelamat walau isinya rusak', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-migrasi', '/ort/m.mjs', new Uint8Array([0, 0, 0, 0]));
    const hasil = await salinDariWorkboxLama(m, dep);
    expect(hasil.disalin).toEqual([]);
    expect(await dep.cache!.has('hris-data-migrasi')).toBe(false);
  });
});

describe('gantiVersi', () => {
  it('menandai rev baru lengkap setelah lolos', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    await gantiVersi(m, dep);
    const c = await dep.cache!.open('hris-data-r' + m.rev);
    expect(await c.match('/__lengkap')).toBeDefined();
  });

  it('tidak menandai rev yang belum lengkap', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await expect(gantiVersi(m, dep)).rejects.toThrow();
    const c = await dep.cache!.open('hris-data-r' + m.rev);
    expect(await c.match('/__lengkap')).toBeUndefined();
  });

  it('menghapus cache lama hanya setelah rev baru lolos penuh', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    await isiCache(dep, 'hris-data-rlama999', '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const hapus = await gantiVersi(m, dep);
    expect(hapus).toEqual(['hris-data-rlama999']);
    expect(await dep.cache!.has('hris-data-rlama999')).toBe(false);
    expect(await dep.cache!.has('hris-data-r' + m.rev)).toBe(true);
  });

  it('tidak menghapus apa pun bila rev baru belum lengkap', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-rlama999', '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    await expect(gantiVersi(m, dep)).rejects.toThrow();
    expect(await dep.cache!.has('hris-data-rlama999')).toBe(true);
  });
});

describe('siapkanPenyimpanan', () => {
  it('meminta persist dan melaporkan sisa ruang', async () => {
    const dep = buatDep({
      gudang: {
        persist: async () => true,
        estimate: async () => ({ quota: 100_000_000, usage: 10_000_000 }),
      } as StorageManager,
    });
    expect(await siapkanPenyimpanan(dep)).toEqual({ persisten: true, sisaByte: 90_000_000, sempit: false });
  });

  it('menandai sempit bila sisa di bawah 60 MB', async () => {
    const dep = buatDep({
      gudang: {
        persist: async () => false,
        estimate: async () => ({ quota: 100_000_000, usage: 90_000_000 }),
      } as StorageManager,
    });
    const hasil = await siapkanPenyimpanan(dep);
    expect(hasil.sempit).toBe(true);
    expect(hasil.sisaByte).toBe(10_000_000);
  });

  it('tetap jalan tanpa StorageManager', async () => {
    expect(await siapkanPenyimpanan(buatDep({ gudang: undefined }))).toEqual({
      persisten: false,
      sisaByte: null,
      sempit: false,
    });
  });
});
