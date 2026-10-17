import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { DaftarWajah } from './DaftarWajah';
import { PenyediaAuth } from '../lib/auth';

vi.mock('../lib/wajah/Kamera', () => ({
  Kamera: (p: { videoRef?: { current: HTMLVideoElement | null }; onSiap?: (siap: boolean) => void }) => {
    if (p.videoRef) p.videoRef.current = document.createElement('video');
    useEffect(() => {
      p.onSiap?.(true);
    });
    return <div data-testid="kamera" />;
  },
  jepret: async () => ({
    blob: new Blob(['foto'], { type: 'image/jpeg' }),
    piksel: { width: 4, height: 4, rgb: new Float32Array(48).fill(128) },
  }),
}));

vi.mock('../lib/wajah/wajah', async (impor) => ({
  ...((await impor()) as object),
  muatModel: async () => {},
  embedDariPiksel: async () => new Array(128).fill(0.2),
}));

vi.mock('../lib/data', async (impor) => ({
  ...((await impor()) as object),
  pemeriksaanCepat: async () => ({ siap: true, revAktif: null, pembaruan: false }),
}));

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <DaftarWajah />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('DaftarWajah', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('tombol mati sampai setuju, lalu kirim dengan consent', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ data: { ok: true } }), { status: 201 })) as never;
    tampil();
    const tombol = screen.getByRole('button', { name: /daftarkan wajah/i });
    expect(tombol.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(tombol.hasAttribute('disabled')).toBe(false);
    fireEvent.click(tombol);
    expect(await screen.findByText('Wajah terdaftar dan langsung aktif.')).toBeTruthy();
    const panggil = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    if (!panggil) throw new Error('fetch tak terpanggil.');
    expect(String(panggil[0])).toMatch(/\/hris\/faces\/me$/);
    const badan = JSON.parse(String(panggil[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ model: 'sface-2021dec-int8', consent: true });
    expect(badan.descriptor).toHaveLength(128);
  });
});
