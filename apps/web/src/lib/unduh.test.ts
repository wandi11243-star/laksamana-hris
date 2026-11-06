import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ambilBlobTerlindungi, normalkanJalurServer, unduhTerlindungi } from './unduh';
import { apiBaseUrl } from './konfig';

describe('normalkanJalurServer', () => {
  it('memangkas awalan /api/v1 milik base agar tidak ganda', () => {
    const dasar = apiBaseUrl();
    if (!dasar.endsWith('/api/v1')) return;
    expect(normalkanJalurServer('/api/v1/hris/punches/abc/photo')).toBe('/hris/punches/abc/photo');
  });

  it('membiarkan jalur relatif-ke-base apa adanya', () => {
    expect(normalkanJalurServer('/hris/faces/u-1/photo')).toBe('/hris/faces/u-1/photo');
  });
});

describe('unduhTerlindungi', () => {
  const buatUrl = vi.fn((): string => 'blob:uji');
  const cabutUrl = vi.fn();

  const fetchSemu = (status: number) =>
    vi.fn(async (): Promise<Response> => new Response(new Blob(['isi']), { status }));

  beforeEach(() => {
    vi.useFakeTimers();
    URL.createObjectURL = buatUrl as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = cabutUrl;
    buatUrl.mockClear();
    cabutUrl.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('jangkar menempel di DOM saat diklik (Firefox/Safari menolak yang lepas)', async () => {
    vi.stubGlobal('fetch', fetchSemu(200));
    let menempelSaatKlik = false;
    const mata = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        menempelSaatKlik = document.body.contains(this);
      });

    await unduhTerlindungi('/hris/bukti/abc', 'bukti.jpg');

    expect(mata).toHaveBeenCalledOnce();
    expect(menempelSaatKlik).toBe(true);
    expect(document.body.querySelector('a')).toBeNull();
  });

  it('pencabutan URL ditunda setelah klik (bukan sinkron)', async () => {
    vi.stubGlobal('fetch', fetchSemu(200));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    await unduhTerlindungi('/hris/bukti/abc', 'bukti.jpg');

    expect(buatUrl).toHaveBeenCalledOnce();
    expect(cabutUrl).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(cabutUrl).toHaveBeenCalledWith('blob:uji');
  });

  it('jalur galat melempar pesan Indonesia tanpa membuat URL', async () => {
    vi.stubGlobal('fetch', fetchSemu(404));
    await expect(unduhTerlindungi('/hris/hilang', 'x.jpg')).rejects.toThrow('Berkas tidak ada.');
    vi.stubGlobal('fetch', fetchSemu(500));
    await expect(unduhTerlindungi('/hris/hilang', 'x.jpg')).rejects.toThrow('Berkas gagal dimuat.');
    expect(buatUrl).not.toHaveBeenCalled();
    expect(cabutUrl).not.toHaveBeenCalled();
  });

  it('ambilBlobTerlindungi mengembalikan blob ber-token tanpa membuat URL', async () => {
    vi.stubGlobal('fetch', fetchSemu(200));
    const blob = await ambilBlobTerlindungi('/hris/klaim/k1/struk');
    expect(blob).toBeInstanceOf(Blob);
    expect(buatUrl).not.toHaveBeenCalled();
  });
});
