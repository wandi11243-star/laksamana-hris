import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenjagaPayroll, bolehPayroll } from './PenjagaPayroll';
import { PenyediaAuth } from '../../lib/auth';

// Payroll gate: narrower than TataLetakKelola's general bolehKelola check —
// only full-scope HR (lingkup 'semua') opens payroll screens.
function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

function tampil(lingkup: string, opsi: { bolehFinance?: boolean; rute?: string } = {}) {
  global.fetch = vi.fn(async () => json({ lingkup, bolehKelola: true, bolehFinance: opsi.bolehFinance ?? false, perhatian: [] })) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[opsi.rute ?? '/kelola/payroll/pengaturan']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/" element={<p>Beranda kru.</p>} />
            <Route
              path="kelola/payroll/pengaturan"
              element={
                <PenjagaPayroll>
                  <p>Pengaturan payroll.</p>
                </PenjagaPayroll>
              }
            />
            <Route
              path="kelola/payroll/run"
              element={
                <PenjagaPayroll financeBoleh>
                  <p>Run payroll Finance.</p>
                </PenjagaPayroll>
              }
            />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('PenjagaPayroll', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('bolehPayroll hanya untuk lingkup semua', () => {
    expect(bolehPayroll({ lingkup: 'semua' })).toBe(true);
    expect(bolehPayroll({ lingkup: 'divisi' })).toBe(false);
    expect(bolehPayroll({ lingkup: 'sendiri' })).toBe(false);
    expect(bolehPayroll(null)).toBe(false);
    expect(bolehPayroll(undefined)).toBe(false);
  });

  it('HR penuh melihat halaman payroll', async () => {
    tampil('semua');
    expect(await screen.findByText('Pengaturan payroll.')).toBeTruthy();
  });

  it('Kepala Divisi dialihkan ke Beranda kru', async () => {
    tampil('divisi');
    expect(await screen.findByText('Beranda kru.')).toBeTruthy();
    expect(screen.queryByText('Pengaturan payroll.')).toBeNull();
  });

  it('Finance hanya membuka rute Run saat diminta', async () => {
    tampil('sendiri', { bolehFinance: true, rute: '/kelola/payroll/run' });
    expect(await screen.findByText('Run payroll Finance.')).toBeTruthy();
  });

  it('Finance tetap ditolak di layar HR yang tidak membuka financeBoleh', async () => {
    tampil('sendiri', { bolehFinance: true });
    expect(await screen.findByText('Beranda kru.')).toBeTruthy();
    expect(screen.queryByText('Pengaturan payroll.')).toBeNull();
  });

  it('luring + cache lingkup penuh + sesi lokal → layar tetap terbuka (I3)', async () => {
    localStorage.setItem('hris_token', 'tes');
    localStorage.setItem('hris_nama', 'HR');
    localStorage.setItem('hris_lingkup', 'semua');
    global.fetch = vi.fn(async () => {
      throw new TypeError('offline');
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={['/kelola/payroll/pengaturan']}>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <Routes>
              <Route path="/" element={<p>Beranda kru.</p>} />
              <Route
                path="kelola/payroll/pengaturan"
                element={
                  <PenjagaPayroll>
                    <p>Pengaturan payroll.</p>
                  </PenjagaPayroll>
                }
              />
            </Routes>
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Pengaturan payroll.')).toBeTruthy();
    localStorage.removeItem('hris_token');
    localStorage.removeItem('hris_nama');
    localStorage.removeItem('hris_lingkup');
  });
});
