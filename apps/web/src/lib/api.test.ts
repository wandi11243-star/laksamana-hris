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

describe('batas waktu panggilan', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  const macet = () =>
    vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<never>((_ok, gagal) => {
          init?.signal?.addEventListener('abort', () => gagal(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
        }),
    );

  it('panggilan yang tidak dijawab menjadi ApiError timeout, bukan menunggu selamanya', async () => {
    global.fetch = macet() as never;
    const c = createClient({ baseUrl: 'https://x', timeoutMs: 20 });
    await expect(c.get('/hris/me/today')).rejects.toMatchObject({ code: 'timeout', status: 0 });
    expect(pesanError('timeout')).toMatch(/terlalu lama/);
  });

  it('daftar berhalaman juga kena batas waktu', async () => {
    global.fetch = macet() as never;
    const c = createClient({ baseUrl: 'https://x', timeoutMs: 20 });
    await expect(c.halaman('/a')).rejects.toMatchObject({ code: 'timeout' });
  });

  it('jawaban yang datang tepat waktu tidak terpengaruh', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, { data: { ok: 1 } })) as never;
    const c = createClient({ baseUrl: 'https://x', timeoutMs: 5000 });
    await expect(c.get('/a')).resolves.toEqual({ ok: 1 });
  });

  it('tanpa timeoutMs perilaku lama: fetch dipanggil tanpa signal', async () => {
    const f = vi.fn().mockResolvedValue(jsonResponse(200, { data: 1 }));
    global.fetch = f as never;
    await createClient({ baseUrl: 'https://x' }).get('/a');
    expect((f.mock.calls[0] as [string, RequestInit])[1].signal).toBeUndefined();
  });
});
