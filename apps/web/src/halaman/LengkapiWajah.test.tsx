import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { LengkapiWajah } from './LengkapiWajah';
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

vi.mock('../lib/sidik', () => ({
  mintaSidik: async () => ({ descriptor: new Array(128).fill(0.2), arah: 'lurus', buktiWajah: 'bukti-x' }),
}));

const today = {
  siapa: { id: 'u1', nama: 'Kru' },
  tgl: 'Sab, 17 Okt 2026',
  waktuServer: 0,
  jam: '09:47',
  shift: null,
  masuk: null,
  pulang: null,
  wajahTerdaftar: true,
  wajahJumlah: 2,
  lokasi: [],
  perhatian: [],
  lingkup: 'sendiri',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message: code } }), { status });
}

function tampil(tambah: unknown, gantiToday: Record<string, unknown> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  global.fetch = vi.fn(async (url: string) => {
    if (String(url).endsWith('/hris/me/today')) return json({ ...today, ...gantiToday });
    if (String(url).endsWith('/hris/faces/me/tambah')) {
      if (tambah && typeof tambah === 'object' && 'status' in (tambah as object)) {
        const t = tambah as { status: number; code: string };
        return galat(t.code, t.status);
      }
      return json(tambah);
    }
    return galat('unknown', 500);
  }) as never;
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <LengkapiWajah />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('LengkapiWajah', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('tambah sukses menampilkan jumlah baru', async () => {
    tampil({ user_id: 'u1', jumlah_descriptor: 3 });
    fireEvent.click(await screen.findByRole('button', { name: /tambah foto/i }));
    expect(await screen.findByText(/wajah lengkap \(3 dari 3 foto\)/i)).toBeTruthy();
    const panggil = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).endsWith('/hris/faces/me/tambah'),
    );
    const badan = JSON.parse(String(panggil?.[1]?.body ?? '{}'));
    expect(badan.descriptor).toHaveLength(128);
    expect(badan.buktiWajah).toBe('bukti-x');
    expect(screen.queryByRole('link', { name: /siapkan/i })).toBeNull();
  });

  it('404 menampilkan layar tak didukung', async () => {
    tampil({ status: 404, code: 'not_found' });
    fireEvent.click(await screen.findByRole('button', { name: /tambah foto/i }));
    expect(await screen.findByText(/server belum mendukung/i)).toBeTruthy();
  });

  it('422 wajah_tidak_cocok memakai pesan baku', async () => {
    tampil({ status: 422, code: 'wajah_tidak_cocok' });
    fireEvent.click(await screen.findByRole('button', { name: /tambah foto/i }));
    expect(await screen.findByText(/wajah tidak cocok dengan yang terdaftar/i)).toBeTruthy();
  });

  it('server lama tanpa wajahJumlah langsung tak didukung', async () => {
    tampil({ user_id: 'u1', jumlah_descriptor: 3 }, { wajahJumlah: undefined, wajahTerdaftar: true });
    expect(await screen.findByText(/server belum mendukung/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /tambah foto/i })).toBeNull();
  });
});
