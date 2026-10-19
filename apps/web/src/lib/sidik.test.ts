import { describe, expect, it, vi } from 'vitest';
import { GalatSidik, mintaSidik } from './sidik';

const DESKRIPTOR = new Array(128).fill(0.1);

function jawab(status: number, badan: unknown): Response {
  return new Response(JSON.stringify(badan), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('mintaSidik', () => {
  it('200 mengembalikan descriptor + arah + bukti', async () => {
    const ambil = vi.fn(async () => jawab(200, { descriptor: DESKRIPTOR, arah: 'kiri', buktiWajah: 'bukti-x' }));
    const hasil = await mintaSidik('foto', 'sface-2021dec-int8', ambil as never);
    expect(hasil).toEqual({ descriptor: DESKRIPTOR, arah: 'kiri', buktiWajah: 'bukti-x' });
    const panggil = ambil.mock.calls[0] as unknown as [string, RequestInit];
    const [url, init] = panggil;
    expect(url).toBe('/face/v1/sidik');
    expect(JSON.parse(String(init.body))).toEqual({ foto: 'foto', model: 'sface-2021dec-int8' });
  });

  it('timeout menjadi layanan_mati', async () => {
    const ambil = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<never>((_selesai, gagal) => {
          init?.signal?.addEventListener('abort', () => {
            gagal(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          });
        }),
    );
    await expect(mintaSidik('foto', 'sface-2021dec-int8', ambil as never, 30)).rejects.toMatchObject({
      jenis: 'layanan_mati',
    });
  });

  it('jaringan putus menjadi layanan_mati', async () => {
    const ambil = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(mintaSidik('foto', 'sface-2021dec-int8', ambil as never)).rejects.toMatchObject({
      jenis: 'layanan_mati',
    });
  });

  it('503 menjadi sibuk, 429 menjadi terlalu_sering', async () => {
    const sibuk = vi.fn(async () => jawab(503, { error: { code: 'sibuk', message: 'penuh' } }));
    await expect(mintaSidik('foto', 'sface-2021dec-int8', sibuk as never)).rejects.toMatchObject({ jenis: 'sibuk' });
    const sering = vi.fn(async () => jawab(429, { error: { code: 'terlalu_sering', message: 'sering' } }));
    await expect(mintaSidik('foto', 'sface-2021dec-int8', sering as never)).rejects.toMatchObject({
      jenis: 'terlalu_sering',
    });
  });

  it('422 wajah membawa kode server', async () => {
    const ambil = vi.fn(async () => jawab(422, { error: { code: 'tidak_ada_wajah', message: 'tak ada' } }));
    let e: unknown;
    try {
      await mintaSidik('foto', 'sface-2021dec-int8', ambil as never);
    } catch (x) {
      e = x;
    }
    expect(e).toBeInstanceOf(GalatSidik);
    const g = e as GalatSidik;
    expect(g.jenis).toBe('wajah');
    expect(g.kode).toBe('tidak_ada_wajah');
    expect(g.message).toBe('tak ada');
  });

  it('base URL bisa diganti untuk dev lokal', async () => {
    const ambil = vi.fn(async () => jawab(200, { descriptor: DESKRIPTOR, arah: 'lurus', buktiWajah: 'b' }));
    await mintaSidik('foto', 'sface-2021dec-int8', ambil as never, 15000, 'http://127.0.0.1:8080/face/v1');
    const panggil = ambil.mock.calls[0] as unknown as [string];
    expect(String(panggil[0])).toBe('http://127.0.0.1:8080/face/v1/sidik');
  });
});
