import { describe, expect, it, vi } from 'vitest';
import { KUNCI_MANIFES, bacaJsonTersimpan } from './dep';
import { GalatData } from './tipe';
import { muatManifes, simpanLolos, bacaLolos } from './manifes';
import { buatDep, buatSimpanSemu, manifesSemu } from './semu';

describe('muatManifes', () => {
  it('memakai jaringan dulu lalu menyimpan salinan', async () => {
    const m = await manifesSemu();
    const ambil = vi.fn(async () => new Response(JSON.stringify(m), { status: 200 }));
    const dep = buatDep({ ambil: ambil as typeof fetch });
    expect(await muatManifes(dep)).toEqual(m);
    expect(ambil).toHaveBeenCalledWith('/data-manifest.json', expect.objectContaining({ cache: 'no-store' }));
    expect(bacaJsonTersimpan(KUNCI_MANIFES, dep)).toEqual(m);
  });

  it('jatuh ke salinan tersimpan saat offline', async () => {
    const m = await manifesSemu();
    const dep = buatDep({
      ambil: vi.fn(async () => {
        throw new TypeError('gagal fetch');
      }) as unknown as typeof fetch,
      daring: () => false,
      simpan: buatSimpanSemu({ [KUNCI_MANIFES]: JSON.stringify(m) }),
    });
    expect(await muatManifes(dep)).toEqual(m);
  });

  it('melempar offline bila tidak ada salinan', async () => {
    const dep = buatDep({
      ambil: vi.fn(async () => {
        throw new TypeError('gagal fetch');
      }) as unknown as typeof fetch,
      daring: () => false,
    });
    const janji = muatManifes(dep);
    await expect(janji).rejects.toBeInstanceOf(GalatData);
    await expect(janji).rejects.toMatchObject({ jenis: 'offline' });
  });

  it('fetch yang gagal total dianggap offline walau onLine true', async () => {
    const dep = buatDep({
      ambil: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
      daring: () => true,
    });
    const janji = muatManifes(dep);
    await expect(janji).rejects.toMatchObject({ jenis: 'offline' });
  });

  it('menolak manifes berbentuk salah', async () => {
    const dep = buatDep({ ambil: vi.fn(async () => new Response('{"rev":1}', { status: 200 })) as unknown as typeof fetch });
    await expect(muatManifes(dep)).rejects.toThrow();
  });
});

describe('lolos tersimpan', () => {
  it('menyimpan dan membaca manifes yang pernah lolos penuh', async () => {
    const m = await manifesSemu();
    const dep = buatDep();
    expect(bacaLolos(dep)).toBeNull();
    simpanLolos(m, dep);
    expect(bacaLolos(dep)).toEqual(m);
  });
});
