import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { BerandaKelola } from './Beranda';

function json(data: unknown): Response { return new Response(JSON.stringify({ data })); }

function pasangMock(tgl: string, lingkup: string) {
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup, tgl, perhatian: [] });
    if (u.endsWith('/hris/settings')) return json({ rosterHariMulai: 20 });
    if (u.includes('/hris/kelola/roster/ringkasan')) return json({ bulan: '2026-11', mulai: '2026-10-20', tenggat: '2026-11-30', terkunci: false, divisi: [
      { divisi_id: '2', divisi: 'Bar', kode: 'BAR', kepala: [], kru: 1, sel_wajib: 30, sel_terisi: 12, persen: 40, sel_kosong: 18, simpan_terakhir: null, selesai: null, peringatan: 0 },
      { divisi_id: '1', divisi: 'Dapur', kode: 'DAPUR', kepala: [], kru: 1, sel_wajib: 30, sel_terisi: 24, persen: 80, sel_kosong: 6, simpan_terakhir: null, selesai: { at: 1, oleh_id: 'u1', oleh: 'Rina' }, peringatan: 0 },
    ] });
    if (u.includes('/hris/queue') || u.includes('/hris/requests?')) return json([]);
    if (u.includes('/hris/kelola/koreksi-absen')) return new Response(JSON.stringify({ data: {}, meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [] } }));
    if (u.includes('/hris/kelola/roster/riwayat')) return new Response(JSON.stringify({ data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 1 } }));
    if (u.includes('/hris/kelola/perubahan-profil')) return new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, per_page: 100 } }));
    return json([]);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><BerandaKelola /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

describe('BerandaKelola ringkasan roster', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('menampilkan ringkasan HR selama jendela pengisian', async () => {
    pasangMock('2026-10-20', 'semua');
    tampil();
    expect(await screen.findByRole('heading', { name: 'Roster November' })).toBeTruthy();
    expect(screen.getByText('1/2 Divisi selesai · tenggat 30 November')).toBeTruthy();
    expect(screen.getByText('Bar')).toBeTruthy();
  });

  it('menyembunyikan kartu setelah jendela berakhir', async () => {
    pasangMock('2026-11-08', 'semua');
    tampil();
    await screen.findByRole('heading', { name: 'Perlu keputusan hari ini' });
    expect(screen.queryByRole('heading', { name: 'Roster November' })).toBeNull();
  });

  it('tidak menampilkan kartu HR kepada Kepala Divisi', async () => {
    pasangMock('2026-10-20', 'divisi');
    tampil();
    await screen.findByRole('heading', { name: 'Perlu keputusan hari ini' });
    expect(screen.queryByRole('heading', { name: 'Roster November' })).toBeNull();
  });
});
