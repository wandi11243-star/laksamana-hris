import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { PayrollLaporan } from './PayrollLaporan';
import { PenyediaAuth } from '../../lib/auth';

function tampil(laporan: Response) {
  global.fetch = vi.fn(async (url: string) =>
    String(url).includes('/hris/payroll/laporan') ? laporan.clone() : new Response(JSON.stringify({ data: [] }), { status: 200 }),
  ) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PayrollLaporan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PayrollLaporan', () => {
  it('menampilkan total dan baris dari snapshot', async () => {
    tampil(new Response(JSON.stringify({ data: { bulan: '2026-11', baris: [{ user_id: 'u1', nama: 'Kru Satu', divisi: 'Bar', total: 3000000 }], jumlah_orang: 1, total: 3000000 } }), { status: 200 }));
    expect(await screen.findByText('Kru Satu')).toBeTruthy();
    expect(screen.getByText('Terkunci')).toBeTruthy();
  });

  it('gaji tiap orang dan total tertutup sampai tombol mata ditekan', async () => {
    tampil(new Response(JSON.stringify({ data: { bulan: '2026-11', baris: [{ user_id: 'u1', nama: 'Kru Satu', divisi: 'Bar', total: 3000000 }, { user_id: 'u2', nama: 'Kru Dua', divisi: 'Bar', total: 4000000 }], jumlah_orang: 2, total: 7000000 } }), { status: 200 }));
    await screen.findByText('Kru Satu');
    expect(document.body.textContent).not.toMatch(/3\.000\.000|4\.000\.000|7\.000\.000/);
    fireEvent.click(screen.getByRole('button', { name: 'Lihat nominal laporan gaji' }));
    expect(screen.getByText('Rp3.000.000')).toBeTruthy();
    expect(screen.getByText('Rp4.000.000')).toBeTruthy();
    expect(screen.getByText('Rp7.000.000')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan nominal laporan gaji' }));
    expect(screen.queryByText('Rp3.000.000')).toBeNull();
  });

  it('bulan belum terkunci menjelaskan langkahnya, bukan galat', async () => {
    tampil(new Response(JSON.stringify({ error: { code: 'run_belum_terkunci', message: 'x' } }), { status: 409 }));
    expect(await screen.findByText(/muncul setelah gaji bulan ini dikunci/)).toBeTruthy();
    expect(screen.queryByText(/Gagal memuat laporan/)).toBeNull();
  });
});
