import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('menawarkan Cuti bersama, menampilkan petunjuk efeknya, dan mengirim jenisnya', async () => {
    global.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url);
      if (path.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
      if (path.includes('/hris/calendar?')) {
        return json([
          { id: 'h1', tanggal: '2026-11-10', nama: 'Hari Pahlawan', jenis: 'NASIONAL', sumber: 'HR' },
          { id: 'h2', tanggal: '2026-11-20', nama: 'Libur kantor', jenis: 'PERUSAHAAN', sumber: 'HR' },
          { id: 'h3', tanggal: '2026-11-23', nama: 'Cuti bersama kantor', jenis: 'CUTI_BERSAMA', sumber: 'HR' },
        ]);
      }
      if (path.endsWith('/hris/calendar') && init?.method === 'POST') return json({ id: 'h4' });
      return json({});
    }) as never;
    tampil();
    const baris = (await screen.findByText(/Cuti bersama kantor/)).closest('li') as HTMLElement;
    expect(within(baris).getByText('Cuti bersama')).toBeTruthy();
    expect(within((screen.getByText(/Libur kantor/)).closest('li') as HTMLElement).getByText('Libur perusahaan')).toBeTruthy();
    expect(within((screen.getByText(/Hari Pahlawan/)).closest('li') as HTMLElement).getByText('Libur nasional')).toBeTruthy();

    const jenis = screen.getByRole('combobox', { name: /Jenis/ });
    expect(screen.queryByText(/tanpa memotong saldo cuti/)).toBeNull();
    fireEvent.change(jenis, { target: { value: 'CUTI_BERSAMA' } });
    expect(screen.getByText('Staf kantor libur tanpa memotong saldo cuti; kru shift tetap hari kerja biasa, tanpa PH.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Tanggal/), { target: { value: '2026-12-24' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Nama/ }), { target: { value: 'Cuti bersama Natal' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah hari libur' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url, init]) =>
      String(url).endsWith('/hris/calendar') && (init as RequestInit).method === 'POST')).toBe(true));
    const call = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url, init]) =>
      String(url).endsWith('/hris/calendar') && (init as RequestInit).method === 'POST');
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ tanggal: '2026-12-24', nama: 'Cuti bersama Natal', jenis: 'CUTI_BERSAMA' });
  });
});
