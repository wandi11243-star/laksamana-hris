import { describe, expect, it, vi } from 'vitest';
import { GalatData, type ProgresUnduh } from './tipe';
import { unduhSemua } from './unduh';
import { buatCacheSemu, buatDep, isiCache, manifesSemu, responsByte, shaSemu } from './semu';

describe('unduhSemua', () => {
  it('mengunduh yang hilang dan melaporkan progres dari total manifes', async () => {
    const m = await manifesSemu();
    const total = m.berkas.reduce((a, b) => a + b.ukuran, 0);
    const isi: Record<string, Uint8Array> = {
      '/ort/m.mjs': new Uint8Array([1, 2, 3, 4]),
      '/ort/m.wasm': new Uint8Array([5, 6, 7, 8, 9]),
    };
    const jejak: ProgresUnduh[] = [];
    const ambil = vi.fn(async (url: string) => {
      // gzip di nginx: Content-Length terkompresi, isi stream sudah
      // didekompresi. Total progres wajib dari manifes, bukan header.
      const b = isi[url]!;
      return new Response(b.buffer as ArrayBuffer, { status: 200, headers: { 'Content-Length': '2' } });
    });
    const dep = buatDep({ ambil: ambil as unknown as typeof fetch });
    await unduhSemua(m, (p) => jejak.push({ ...p, selesaiBerkas: [...p.selesaiBerkas] }), dep);
    expect(ambil).toHaveBeenCalledTimes(2);
    const akhir = jejak[jejak.length - 1]!;
    expect(akhir.totalByte).toBe(total);
    expect(akhir.selesaiByte).toBe(total);
    expect(akhir.selesaiBerkas.sort()).toEqual(['/ort/m.mjs', '/ort/m.wasm']);
    const cache = await dep.cache!.open('hris-data-r' + m.rev);
    expect((await (await cache.match('/ort/m.mjs'))!.blob()).size).toBe(4);
  });

  it('melewati berkas yang sudah lolos tanpa mengunduh lagi', async () => {
    const m = await manifesSemu();
    const ambil = vi.fn(async (url: string) => {
      if (url === '/ort/m.wasm') return responsByte(new Uint8Array([5, 6, 7, 8, 9]));
      throw new Error('tidak boleh dipanggil untuk berkas lolos');
    });
    const dep = buatDep({ ambil: ambil as unknown as typeof fetch });
    await isiCache(dep, 'hris-data-r' + m.rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
    await unduhSemua(m, undefined, dep);
    expect(ambil).toHaveBeenCalledTimes(1);
    expect(ambil).toHaveBeenCalledWith('/ort/m.wasm', { cache: 'no-store' });
  });

  it('mengulang 3x dengan jeda bertambah lalu offline', async () => {
    const m = await manifesSemu();
    const ambil = vi.fn(async () => {
      throw new TypeError('gagal fetch');
    });
    const jeda: number[] = [];
    const dep = buatDep({
      ambil: ambil as unknown as typeof fetch,
      tidur: async (ms) => {
        jeda.push(ms);
      },
    });
    const janji = unduhSemua(m, undefined, dep);
    await expect(janji).rejects.toBeInstanceOf(GalatData);
    await expect(janji).rejects.toMatchObject({ jenis: 'offline' });
    expect(ambil).toHaveBeenCalledTimes(4);
    expect(jeda).toHaveLength(3);
    expect(jeda[0]! < jeda[1]! && jeda[1]! < jeda[2]!).toBe(true);
  });

  it('penyimpanan penuh menjadi galat penuh', async () => {
    const m = await manifesSemu();
    const cache = buatCacheSemu();
    const asli = cache.open.bind(cache);
    cache.open = (async (nama: string) => {
      const c = await asli(nama);
      c.put = async () => {
        throw new DOMException('kuota habis', 'QuotaExceededError');
      };
      return c;
    }) as CacheStorage['open'];
    const dep = buatDep({
      ambil: (async () => responsByte(new Uint8Array([1, 2, 3, 4]))) as unknown as typeof fetch,
      cache,
    });
    const janji = unduhSemua(m, undefined, dep);
    await expect(janji).rejects.toMatchObject({ jenis: 'penuh' });
  });

  it('checksum salah menjadi rusak dan tidak ditulis', async () => {
    const m = await manifesSemu();
    const dep = buatDep({
      ambil: (async () => responsByte(new Uint8Array([9, 9, 9, 9]))) as unknown as typeof fetch,
    });
    const janji = unduhSemua(m, undefined, dep);
    await expect(janji).rejects.toMatchObject({ jenis: 'rusak' });
    const cache = await dep.cache!.open('hris-data-r' + m.rev);
    expect(await cache.match('/ort/m.mjs')).toBeUndefined();
  });

  it('menyimpan tipe isi asli agar SW bisa menyajikan .mjs', async () => {
    const m = await manifesSemu();
    const dep = buatDep({
      ambil: (async (url: string) =>
        new Response(new Uint8Array(url.endsWith('.mjs') ? [1, 2, 3, 4] : [5, 6, 7, 8, 9]), {
          status: 200,
          headers: { 'Content-Type': url.endsWith('.mjs') ? 'application/javascript' : 'application/wasm' },
        })) as unknown as typeof fetch,
    });
    await unduhSemua(m, undefined, dep);
    const cache = await dep.cache!.open('hris-data-r' + m.rev);
    expect((await cache.match('/ort/m.mjs'))!.headers.get('Content-Type')).toBe('application/javascript');
  });

  it('sha256 yang dipakai bisa diverifikasi mandiri', async () => {
    const b = new Uint8Array([1, 2, 3, 4]);
    expect(await shaSemu(b.buffer as ArrayBuffer)).toHaveLength(64);
  });
});
