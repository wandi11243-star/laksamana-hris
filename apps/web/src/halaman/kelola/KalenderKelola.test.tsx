import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { KalenderKelola } from './KalenderKelola';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><KalenderKelola /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

describe('KalenderKelola impor', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('preset nasional mengirim pilihan sebagai JSON dan menampilkan hasil', async () => {
    global.fetch = vi.fn(async (url: string | URL | Request) => {
      const path = String(url);
      if (path.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
      if (path.includes('/hris/calendar/import')) return json({ dibuat: 18, diperbarui: 0 });
      if (path.includes('/hris/calendar?')) return json([]);
      return json({});
    }) as never;
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Impor libur' }));
    expect((await screen.findAllByText('Tahun Baru 2027 Masehi')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan 18 libur' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url, init]) =>
      String(url).includes('/hris/calendar/import') && (init as RequestInit).method === 'POST')).toBe(true));
    const call = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url]) => String(url).includes('/hris/calendar/import'));
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ libur: expect.arrayContaining([
      { tanggal: '2027-01-01', nama: 'Tahun Baru 2027 Masehi', jenis: 'NASIONAL' },
    ]) });
    expect(await screen.findByText('18 libur baru, 0 diperbarui')).toHaveAttribute('role', 'status');
  });
});
