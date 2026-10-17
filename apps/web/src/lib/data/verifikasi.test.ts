import { describe, expect, it } from 'vitest';
import { cekCepat, verifikasiPenuh } from './verifikasi';
import { buatDep, isiCache, isiLengkap, manifesSemu } from './semu';

describe('cekCepat', () => {
  it('siap bila semua berkas ada, ukuran cocok, dan cache bertanda lengkap', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiLengkap(dep, m.rev);
    expect(await cekCepat(m, dep)).toEqual({ siap: true, hilang: [] });
  });

  it('gagal tanpa penanda lengkap walau semua berkas ada', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    expect(await cekCepat(m, dep)).toEqual({ siap: false, hilang: ['/__lengkap'] });
  });

  it('gagal saat berkas hilang', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiLengkap(dep, m.rev);
    await dep.cache!.open('hris-data-r' + m.rev).then((c) => c.delete('/ort/m.wasm'));
    const hasil = await cekCepat(m, dep);
    expect(hasil.siap).toBe(false);
    expect(hasil.hilang).toEqual(['/ort/m.wasm']);
  });

  it('gagal saat ukuran beda walau isi ada', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiLengkap(dep, m.rev);
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2]));
    const hasil = await cekCepat(m, dep);
    expect(hasil.siap).toBe(false);
    expect(hasil.hilang).toEqual(['/ort/m.mjs']);
  });

  it('gagal tanpa Cache Storage', async () => {
    const m = await manifesSemu();
    expect(await cekCepat(m, buatDep({ cache: undefined }))).toEqual({
      siap: false,
      hilang: ['/__lengkap', '/ort/m.mjs', '/ort/m.wasm'],
    });
  });
});

describe('verifikasiPenuh', () => {
  it('lolos bila sha256 semua cocok', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    expect(await verifikasiPenuh(m, dep)).toEqual({ lolos: true, rusak: [] });
  });

  it('menandai berkas yang isinya beda walau ukuran sama', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([9, 9, 9, 9]));
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
    const hasil = await verifikasiPenuh(m, dep);
    expect(hasil.lolos).toBe(false);
    expect(hasil.rusak).toEqual(['/ort/m.mjs']);
  });
});
