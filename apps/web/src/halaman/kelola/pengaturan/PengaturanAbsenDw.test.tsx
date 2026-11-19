import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { PengaturanAbsenDw, bacaAbsenDw } from './PengaturanAbsenDw';

let lingkup = 'semua';
vi.mock('../../../lib/today', () => ({ useToday: () => ({ data: { lingkup } }) }));

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

function tampil(settings: unknown) {
  const panggilan: { url: string; init?: RequestInit }[] = [];
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    panggilan.push({ url, init });
    return json(init?.method === 'PUT' ? settings : settings);
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><PenyediaAuth><PengaturanAbsenDw /></PenyediaAuth></QueryClientProvider>);
  return panggilan;
}

afterEach(() => {
  cleanup();
  lingkup = 'semua';
});

describe('Pengaturan Absen DW', () => {
  it('bacaAbsenDw tahan terhadap server lama dan bentuk salah', () => {
    expect(bacaAbsenDw(undefined)).toEqual({ mulai: '', divisi: [] });
    expect(bacaAbsenDw({ mulai: 'besok', divisi: ['bar', 3] })).toEqual({ mulai: '', divisi: ['bar'] });
    expect(bacaAbsenDw({ mulai: '2026-12-01', divisi: [] })).toEqual({ mulai: '2026-12-01', divisi: [] });
  });

  it('memuat nilai tersimpan dan menyimpan absenDw utuh', async () => {
    const panggilan = tampil({ absenDw: { mulai: '2026-12-01', divisi: ['bar'] } });
    const tanggal = (await screen.findByLabelText('Mulai Absen DW')) as HTMLInputElement;
    await waitFor(() => expect(tanggal.value).toBe('2026-12-01'));
    expect(screen.getByText(/otomatis ditandai Tidak hadir dan tidak dibayar/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Floor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(panggilan.some((c) => c.init?.method === 'PUT')).toBe(true));
    const put = panggilan.find((c) => c.init?.method === 'PUT');
    expect(JSON.parse(String(put?.init?.body))).toEqual({ data: { absenDw: { mulai: '2026-12-01', divisi: ['bar', 'floor'] } } });
  });

  it('tanggal mulai yang sudah lewat minta tekan dua kali', async () => {
    const panggilan = tampil({ absenDw: { mulai: '', divisi: [] } });
    const tanggal = await screen.findByLabelText('Mulai Absen DW');
    fireEvent.change(tanggal, { target: { value: '2020-01-06' } });
    expect(screen.getByRole('alert').textContent).toMatch(/sudah lewat/);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(panggilan.some((c) => c.init?.method === 'PUT')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ya, simpan tanggal lewat' }));
    await waitFor(() => expect(panggilan.some((c) => c.init?.method === 'PUT')).toBe(true));
  });

  it('bukan admin: kontrol terkunci', async () => {
    lingkup = 'divisi';
    tampil({});
    expect(await screen.findByLabelText('Mulai Absen DW')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled();
  });
});
