import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StripSaldo } from './StripSaldo';
import { Beranda } from '../halaman/Beranda';
import { Penjaga } from '../halaman/Penjaga';
import { PenyediaAuth } from '../lib/auth';
import { queryClient } from '../lib/query';

function matiSemua(): void {
  global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/auth/logout')) return new Response(JSON.stringify({ data: {} }));
    void init;
    return new Response(JSON.stringify({ error: { code: 'unauthenticated', message: 'Sesi berakhir.' } }), { status: 401 });
  }) as never;
}

function sesiAda(): void {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('StripSaldo sesi mati', () => {
  it('menampilkan pesan masuk-lagi saat saldo 401 tanpa keluar paksa', async () => {
    matiSemua();
    sesiAda();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <StripSaldo />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Sesi berakhir. Masuk lagi.')).toBeTruthy();
  });

  it('sesi mati mengarahkan ke masuk lewat penjaga', async () => {
    matiSemua();
    sesiAda();
    render(
      <MemoryRouter initialEntries={['/']}>
        <QueryClientProvider client={queryClient}>
          <PenyediaAuth>
            <Routes>
              <Route element={<Penjaga />}>
                <Route path="/" element={<Beranda />} />
              </Route>
              <Route path="/masuk" element={<p>Halaman masuk</p>} />
            </Routes>
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Halaman masuk')).toBeTruthy();
  });
});
