import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Wajah } from './Wajah';
import { PenyediaAuth } from '../../lib/auth';

const BARIS = [
  {
    user_id: 'u1', nama: 'Kru Satu', model: 'sface-2021dec-int8', consent_at: '2026-10-01',
    dibuat_oleh: 'HR', ada_foto: false, version: 1, jumlah_descriptor: 2, gagal_cek_7h: 4,
  },
  {
    user_id: 'u2', nama: 'Kru Dua', model: 'sface-2021dec-int8', consent_at: '2026-10-02',
    dibuat_oleh: 'HR', ada_foto: false, version: 1, jumlah_descriptor: 3, gagal_cek_7h: 0,
  },
];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message: code } }), { status });
}

function tampil(logU1: unknown) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  global.fetch = vi.fn(async (url: string) => {
    if (String(url).endsWith('/hris/faces')) return json(BARIS);
    if (String(url).includes('/hris/faces/u1/cek')) {
      if (logU1 && typeof logU1 === 'object' && 'status' in (logU1 as object)) {
        const l = logU1 as { status: number; code: string };
        return galat(l.code, l.status);
      }
      return json(logU1);
    }
    return galat('unknown', 500);
  }) as never;
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Wajah />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Wajah kelola', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('jumlah foto dan tanda gagal tampil', async () => {
    tampil([]);
    expect(await screen.findByText('Kru Satu')).toBeTruthy();
    expect(screen.getByText('2 dari 3 foto')).toBeTruthy();
    expect(screen.getByText('Perlu lengkapi atau reset')).toBeTruthy();
    expect(screen.getByText('3 dari 3 foto')).toBeTruthy();
  });

  it('log cek menampilkan 10 skor terakhir', async () => {
    tampil([
      { waktu: 1760900000000, skor: 0.1832, cocok: true, model: 'sface-2021dec-int8' },
      { waktu: 1760900100000, skor: 0.7521, cocok: false, model: 'sface-2021dec-int8' },
    ]);
    await screen.findByText('Kru Satu');
    fireEvent.click(screen.getAllByRole('button', { name: /log cek/i })[0] as HTMLElement);
    expect(await screen.findByText(/jarak 0\.1832.*cocok/)).toBeTruthy();
    expect(screen.getByText(/jarak 0\.7521.*gagal/)).toBeTruthy();
  });

  it('log 404 disembunyikan tanpa galat', async () => {
    tampil({ status: 404, code: 'not_found' });
    await screen.findByText('Kru Satu');
    fireEvent.click(screen.getAllByRole('button', { name: /log cek/i })[0] as HTMLElement);
    await new Promise((tunggu) => window.setTimeout(tunggu, 100));
    expect(screen.queryByText(/10 cek terakhir/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
