import { describe, expect, it, vi, afterEach } from 'vitest';
import { ApiError, createClient, humanAlasan, pesanError } from '@laksamana/api';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('pesanError', () => {
  it('memetakan kode antrean dan alasan ke bahasa manusia', () => {
    expect(pesanError('forbidden')).toMatch(/hak|berhak|akses/i);
    expect(humanAlasan(['LUAR_AREA', 'WAJAH'])).toMatch(/area/i);
  });

  it('403 memakai alasan dari server bila ada', () => {
    const server = 'Absen sendiri tidak bisa diputus sendiri; minta HR lain atau Kepala Divisi.';
    expect(pesanError('forbidden', server)).toBe(server);
    expect(pesanError('not_found', 'Ketukan tidak ada.')).toBe('Data tidak ditemukan.');
  });
});

describe('client envelope', () => {
  const realFetch = global.fetch;

  afterEach(() => {
    global.fetch = realFetch;
  });

  it('mengembalikan data pada {data}', async () => {
    global.fetch = vi.fn(async () => jsonResponse(200, { data: { ok: true } })) as never;
    const api = createClient({ baseUrl: 'https://x.test/api/v1', getToken: () => 't' });
    await expect(api.get('/hris/me/today')).resolves.toEqual({ ok: true });
  });

  it('melempar ApiError berkode pada {error}', async () => {
    global.fetch = vi.fn(async () =>
      jsonResponse(403, { error: { code: 'forbidden', message: 'Tidak berhak.' } }),
    ) as never;
    const api = createClient({ baseUrl: 'https://x.test/api/v1', getToken: () => 't' });
    const err = await api.get('/hris/queue').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('forbidden');
  });

  it('mengirim Bearer token', async () => {
    const spy = vi.fn(async () => jsonResponse(200, { data: [] }));
    global.fetch = spy as never;
    const api = createClient({ baseUrl: 'https://x.test/api/v1', getToken: () => 'abc' });
    await api.get('/hris/queue');
    const headers = (spy.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer abc');
  });
});

describe('login: PIN wajib diganti', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    localStorage.clear();
  });

  it('meneruskan harusGantiPin dari jawaban login ke sesi', async () => {
    const { masuk } = await import('./api');
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, { data: { token: 't', user: { id: 'u1', name: 'Rani', harusGantiPin: true } } }));
    expect((await masuk('rani', '1111')).harusGantiPin).toBe(true);
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, { data: { token: 't', user: { id: 'u1', name: 'Rani', harusGantiPin: false } } }));
    expect((await masuk('rani', '4829')).harusGantiPin).toBeUndefined();
  });

  it('403 pin_wajib_ganti membunyikan peristiwa, error lain tidak', async () => {
    const { klien } = await import('./api');
    const { PERISTIWA_PIN_WAJIB } = await import('./peristiwa');
    const dengar = vi.fn();
    window.addEventListener(PERISTIWA_PIN_WAJIB, dengar);
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(403, { error: { code: 'forbidden', message: 'x' } }));
    await expect(klien.get('/a')).rejects.toBeInstanceOf(ApiError);
    expect(dengar).not.toHaveBeenCalled();
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(403, { error: { code: 'pin_wajib_ganti', message: 'x' } }));
    await expect(klien.get('/a')).rejects.toBeInstanceOf(ApiError);
    expect(dengar).toHaveBeenCalledTimes(1);
    window.removeEventListener(PERISTIWA_PIN_WAJIB, dengar);
  });
});
