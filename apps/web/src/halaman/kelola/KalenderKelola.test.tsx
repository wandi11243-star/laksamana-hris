import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  const tigaLibur = [
    { id: 'h1', tanggal: '2026-11-10', nama: 'Hari Pahlawan', jenis: 'NASIONAL', sumber: 'HR' },
    { id: 'h2', tanggal: '2026-11-20', nama: 'Libur kantor', jenis: 'PERUSAHAAN', sumber: 'HR' },
    { id: 'h3', tanggal: '2026-11-23', nama: 'Cuti bersama kantor', jenis: 'CUTI_BERSAMA', sumber: 'HR' },
  ];

  function pasangFetch(tambahan?: (path: string, init?: RequestInit) => Response | undefined) {
    global.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url);
      const khusus = tambahan?.(path, init);
      if (khusus) return khusus;
      if (path.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
      if (path.includes('/hris/calendar?')) return json(path.includes('dari=2026') ? tigaLibur : []);
      return json({});
    }) as never;
  }

  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 16, 9)); });
  afterEach(() => { vi.useRealTimers(); });

  it('menampilkan ringkasan, daftar per jenis, dan tanggal berwarna di kalender', async () => {
    pasangFetch();
    tampil();
    expect(await screen.findByText('3 libur · 1 nasional · 1 cuti bersama · 1 perusahaan')).toBeTruthy();
    const daftar = screen.getByRole('complementary', { name: 'Daftar libur 2026' });
    expect(within(within(daftar).getByText('Cuti bersama kantor').closest('li') as HTMLElement).getByText('Cuti bersama')).toBeTruthy();
    expect(within(within(daftar).getByText('Libur kantor').closest('li') as HTMLElement).getByText('Perusahaan')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Selasa, 10 November 2026, Hari Pahlawan, Libur nasional' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Senin, 16 November 2026' })).toHaveAttribute('aria-current', 'date');
  });

  it('klik tanggal kosong membuka form dengan tanggal terisi dan mengirim jenis Cuti bersama', async () => {
    pasangFetch((path, init) => (path.endsWith('/hris/calendar') && init?.method === 'POST' ? json({ id: 'h4' }) : undefined));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Kamis, 24 Desember 2026' }));
    const lembar = await screen.findByRole('dialog', { name: 'Tambah hari libur' });
    expect(within(lembar).getByText('Kamis, 24 Desember 2026')).toBeTruthy();
    expect(within(lembar).getByText('Staf kantor libur tanpa memotong saldo cuti; kru shift tetap hari kerja biasa, tanpa PH.')).toBeTruthy();
    fireEvent.click(within(lembar).getByRole('button', { name: 'Simpan libur' }));
    expect(within(lembar).getByRole('alert').textContent).toBe('Isi nama hari libur.');
    fireEvent.change(within(lembar).getByRole('textbox', { name: /Nama/ }), { target: { value: 'Cuti bersama Natal' } });
    fireEvent.click(within(lembar).getByRole('radio', { name: /Cuti bersama/ }));
    fireEvent.click(within(lembar).getByRole('button', { name: 'Simpan libur' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url, init]) =>
      String(url).endsWith('/hris/calendar') && (init as RequestInit).method === 'POST')).toBe(true));
    const call = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([url, init]) =>
      String(url).endsWith('/hris/calendar') && (init as RequestInit).method === 'POST');
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({ tanggal: '2026-12-24', nama: 'Cuti bersama Natal', jenis: 'CUTI_BERSAMA' });
  });

  it('hapus libur meminta konfirmasi dulu', async () => {
    pasangFetch((path, init) => (init?.method === 'DELETE' ? json({ hapus: 1 }) : undefined));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Hari Pahlawan, Libur nasional/ }));
    const lembar = await screen.findByRole('dialog', { name: 'Detail hari libur' });
    expect(within(lembar).getByText(/Kru shift yang masuk dapat \+1 PH/)).toBeTruthy();
    fireEvent.click(within(lembar).getByRole('button', { name: 'Hapus libur' }));
    const yakin = await screen.findByRole('dialog', { name: 'Hapus hari libur?' });
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'DELETE')).toBe(false);
    fireEvent.click(within(yakin).getByRole('button', { name: 'Ya, hapus' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([url, init]) =>
      String(url).endsWith('/hris/calendar/h1') && (init as RequestInit).method === 'DELETE')).toBe(true));
  });

  it('kalender satu tab stop dengan navigasi panah, tahun diganti lewat tombol', async () => {
    pasangFetch();
    tampil();
    const hariIni = await screen.findByRole('button', { name: 'Senin, 16 November 2026' });
    expect(hariIni).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('button', { name: 'Selasa, 17 November 2026' })).toHaveAttribute('tabindex', '-1');
    hariIni.focus();
    fireEvent.keyDown(hariIni, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Senin, 23 November 2026, Cuti bersama kantor/ }));
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'PageDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rabu, 23 Desember 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tahun berikutnya' }));
    expect(await screen.findByText(/Belum ada libur untuk 2027/)).toBeTruthy();
  });
});
