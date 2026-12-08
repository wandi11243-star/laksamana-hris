import { describe, expect, it, vi } from 'vitest';
import { GalatSidik, mintaSidik } from './sidik';

const DESKRIPTOR = new Array(128).fill(0.1);

function jawab(status: number, badan: unknown): Response {
  return new Response(JSON.stringify(badan), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('mintaSidik', () => {
  it('sibuk lalu berhasil: dicoba ulang otomatis', async () => {
    const ambil = vi
      .fn()
      .mockResolvedValueOnce(jawab(503, { error: { code: 'sibuk', message: 'ramai' } }))
      .mockResolvedValueOnce(jawab(200, { descriptor: DESKRIPTOR, arah: 'lurus', buktiWajah: 'b' }));
    const hasil = await mintaSidik('foto', 'auraface-v1', ambil as never, undefined, undefined, [0]);
    expect(hasil.buktiWajah).toBe('b');
    expect(ambil).toHaveBeenCalledTimes(2);
  });

  it('galat wajah tidak dicoba ulang', async () => {
    const ambil = vi.fn(async () => jawab(422, { error: { code: 'tidak_ada_wajah', message: 'x' } }));
    await expect(mintaSidik('foto', 'auraface-v1', ambil as never, undefined, undefined, [0, 0])).rejects.toMatchObject({ jenis: 'wajah' });
    expect(ambil).toHaveBeenCalledTimes(1);
  });

  it('200 mengembalikan descriptor + arah + bukti', async () => {
    const ambil = vi.fn(async () => jawab(200, { descriptor: DESKRIPTOR, arah: 'kiri', buktiWajah: 'bukti-x' }));
    const hasil = await mintaSidik('foto', 'auraface-v1', ambil as never);
    expect(hasil).toEqual({ descriptor: DESKRIPTOR, arah: 'kiri', buktiWajah: 'bukti-x' });
    const panggil = ambil.mock.calls[0] as unknown as [string, RequestInit];
    const [url, init] = panggil;
    expect(url).toBe('/face/v1/sidik');
    expect(JSON.parse(String(init.body))).toEqual({ foto: 'foto', model: 'auraface-v1' });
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
    await expect(mintaSidik('foto', 'auraface-v1', ambil as never, 30)).rejects.toMatchObject({
      jenis: 'layanan_mati',
    });
  });

  it('jaringan putus menjadi layanan_mati', async () => {
    const ambil = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(mintaSidik('foto', 'auraface-v1', ambil as never)).rejects.toMatchObject({
      jenis: 'layanan_mati',
    });
  });

  it('503 menjadi sibuk, 429 menjadi terlalu_sering', async () => {
    const sibuk = vi.fn(async () => jawab(503, { error: { code: 'sibuk', message: 'penuh' } }));
    await expect(mintaSidik('foto', 'auraface-v1', sibuk as never, undefined, undefined, [0, 0])).rejects.toMatchObject({ jenis: 'sibuk' });
    // Two automatic retries before the error reaches the screen.
    expect(sibuk).toHaveBeenCalledTimes(3);
    const sering = vi.fn(async () => jawab(429, { error: { code: 'terlalu_sering', message: 'sering' } }));
    await expect(mintaSidik('foto', 'auraface-v1', sering as never, undefined, undefined, [])).rejects.toMatchObject({
      jenis: 'terlalu_sering',
    });
  });

  it('422 wajah membawa kode server', async () => {
    const ambil = vi.fn(async () => jawab(422, { error: { code: 'tidak_ada_wajah', message: 'tak ada' } }));
    let e: unknown;
    try {
      await mintaSidik('foto', 'auraface-v1', ambil as never);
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
    await mintaSidik('foto', 'auraface-v1', ambil as never, 15000, 'http://127.0.0.1:8080/face/v1');
    const panggil = ambil.mock.calls[0] as unknown as [string];
    expect(String(panggil[0])).toBe('http://127.0.0.1:8080/face/v1/sidik');
  });
});
