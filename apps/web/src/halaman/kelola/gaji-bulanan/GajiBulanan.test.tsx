import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GajiBulanan } from './GajiBulanan';
import { PenyediaAuth } from '../../../lib/auth';

vi.mock('../../../komponen/SaklarNominal', async () => import('../../../komponen/saklar-nominal-terbuka'));

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

function tahun(t: number) {
  const bulan = Array.from({ length: 12 }, (_, i) => ({
    bulan: `${t}-${String(i + 1).padStart(2, '0')}`, status: 'BELUM', jumlah_orang: null as number | null,
    total_thp: null as number | null, dari_talenta: false,
  }));
  bulan[0] = { ...bulan[0]!, status: 'TERKUNCI', jumlah_orang: 42, total_thp: 93304356, dari_talenta: true };
  bulan[1] = { ...bulan[1]!, status: 'DRAF' };
  return { tahun: t, bulan, total_thp: 93304356 };
}

function tampil() {
  const f = vi.fn(async (url: string) => {
    const m = /\/hris\/payroll\/tahun\/(\d{4})/.exec(String(url));
    return json(m ? tahun(Number(m[1])) : null);
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/payroll/run?tahun=2026']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <GajiBulanan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

beforeEach(() => localStorage.setItem('hris_token', 'tes'));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('GajiBulanan per tahun', () => {
  it('menampilkan dua belas bulan dengan total dan status', async () => {
    tampil();
    const januari = await screen.findByRole('link', { name: /Januari/ });
    expect(januari.textContent).toContain('Sudah dibayar');
    expect(januari.textContent).toContain('Rp93.304.356');
    expect(januari.textContent).toContain('42 orang');
    expect(januari.getAttribute('href')).toBe('/kelola/payroll/run?bulan=2026-01');
    expect(screen.getByRole('link', { name: /Februari/ }).textContent).toContain('Draf');
    expect(screen.getByRole('list', { name: 'Bulan 2026' }).querySelectorAll('li')).toHaveLength(12);
  });

  it('pindah tahun meminta data tahun itu', async () => {
    const f = tampil();
    await screen.findByRole('link', { name: /Januari/ });
    fireEvent.click(screen.getByRole('button', { name: 'Tahun sebelumnya' }));
    await screen.findByRole('list', { name: 'Bulan 2025' });
    expect(f.mock.calls.some(([u]) => String(u).includes('/hris/payroll/tahun/2025'))).toBe(true);
  });
});
