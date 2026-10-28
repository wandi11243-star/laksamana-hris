import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Penjaga } from '../halaman/Penjaga';
import { PenyediaAuth } from './auth';
import { TOKEN_KEY } from './konfig';
import { KUNCI_TODAY, useToday } from './today';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function Probe({ nama }: { nama: string }) {
  const q = useToday();
  if (q.isPending) return <p>memuat</p>;
  if (q.isError) return <p>gagal</p>;
  return <p>{nama} ok {q.data.tgl}</p>;
}

function Sampul({ client, anak }: { client: QueryClient; anak: React.ReactNode }) {
  return (
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <PenyediaAuth>{anak}</PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

// Dua layar membaca /hris/me/today lewat satu kunci: layar kedua memakai
// cache layar pertama selama staleTime, tanpa fetch ulang.
describe('useToday', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('memakai satu kunci today untuk semua layar', () => {
    expect(KUNCI_TODAY).toEqual(['today']);
  });

  it('layar kedua memakai cache layar pertama tanpa fetch ulang', async () => {
    let panggilToday = 0;
    global.fetch = vi.fn(async (url: string) => {
      if (String(url).endsWith('/hris/me/today')) {
        panggilToday += 1;
        return json({ lingkup: 'semua', tgl: '2026-10-28' });
      }
      return json({});
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(<Sampul client={qc} anak={<Probe nama="a" />} />);
    await screen.findByText('a ok 2026-10-28');
    rerender(<Sampul client={qc} anak={<Probe nama="b" />} />);
    await screen.findByText('b ok 2026-10-28');
    await new Promise((selesai) => setTimeout(selesai, 50));
    expect(panggilToday).toBe(1);
  });

  it('sesi mati mengeluarkan dan penjaga mengarah ke /masuk', async () => {
    localStorage.setItem(TOKEN_KEY, 'kedaluwarsa');
    localStorage.setItem('hris_nama', 'Rina');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/auth/logout')) return json({});
      if (u.endsWith('/hris/me/today')) {
        return new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'Sesi berakhir.' } }), { status: 401 });
      }
      return json({});
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={['/rahasia']}>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <Routes>
              <Route path="/masuk" element={<p>Halaman masuk</p>} />
              <Route element={<Penjaga />}>
                <Route path="/rahasia" element={<Probe nama="rahasia" />} />
              </Route>
            </Routes>
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Halaman masuk')).toBeTruthy();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
