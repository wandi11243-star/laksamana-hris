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
