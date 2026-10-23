import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Beranda } from './Beranda';
import { PenyediaAuth } from '../lib/auth';
import { queryClient } from '../lib/query';

const ringkas = {
  id: 'p1', judul: 'Catatan untuk kru', cuplikan: 'Baca jadwal minggu ini.', status: 'published',
  semua: true, divisi_ids: [], divisi_nama: [], author_id: 'u-admin', author_name: 'Ayu',
  created_at: '2026-10-22T01:00:00Z', published_at: '2026-10-22T01:00:00Z',
  updated_at: '2026-10-22T01:00:00Z', berubah: 1,
};

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }));
}

describe('Beranda announcements', () => {
  afterEach(() => {
    cleanup();
    queryClient.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps reminders under Perlu perhatian and opens a full announcement drawer', async () => {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({
        tgl: '2026-10-22', shift: null, ketukanHariIni: [], perhatian: [{ kode: 'a1', judul: 'Cek saldo', pesan: 'Saldo hampir habis.' }],
        masuk: null, pulang: null, wajahTerdaftar: false, wajahJumlah: 0, bolehKelola: false, bolehPengumuman: false,
      });
      if (u.includes('/hris/me/jadwal')) return json([]);
      if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
      if (u.endsWith('/hris/pengumuman')) return json([ringkas]);
      if (u.endsWith('/hris/pengumuman/p1')) return json({ ...ringkas, isi: 'Isi lengkap untuk seluruh kru.' });
      return json({ error: { code: 'unknown', message: 'unknown' } });
    }) as never;

    render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'Perlu perhatian' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Catatan untuk kru/ }));
    expect(await screen.findByText('Isi lengkap untuk seluruh kru.')).toBeTruthy();
    expect(within(await screen.findByRole('dialog', { name: 'Catatan untuk kru' })).getByText(/Ayu ·/)).toBeTruthy();
  });

  it('warns about an unclosed yesterday clock-in with a correction link', async () => {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({
        tgl: '2026-10-22', shift: null, ketukanHariIni: [], perhatian: [],
        masuk: null, pulang: null, wajahTerdaftar: false, wajahJumlah: 0, bolehKelola: false, bolehPengumuman: false,
        sisaKemarin: { tanggal_kerja: '2026-10-21', arah: 'PULANG', masuk_jam: '22:04', masuk_waktu: 1 },
      });
      if (u.includes('/hris/me/jadwal')) return json([]);
      if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
      if (u.endsWith('/hris/pengumuman')) return json([]);
      return json({ error: { code: 'unknown', message: 'unknown' } });
    }) as never;

    render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'Kemarin belum clock-out' })).toBeTruthy();
    expect(screen.getByText(/22:04 tanpa pulang/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ajukan koreksi absen' })).toBeTruthy();
  });
});
