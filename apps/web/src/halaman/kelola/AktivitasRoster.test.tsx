import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AktivitasRoster } from './AktivitasRoster';
import { PenyediaAuth } from '../../lib/auth';

const item = { id: 'save-1', waktu: new Date('2026-10-24T02:12:00Z').getTime(), aktor: 'Kepala Divisi A', aktor_user_id: 'a1', peran: 'KEPALA', divisi: ['Dapur'], tanggal_dari: '2026-10-24', tanggal_sampai: '2026-10-31', jumlah_isi: 2, jumlah_hapus: 0, jumlah_berubah: 2, catatan: 'Penyesuaian akhir pekan' };
const event = { id: 'event-1', waktu: item.waktu, aktor: item.aktor, sumber: 'EDIT_MANUAL', user_id: 'u1', nama: 'Andi', divisi_kode: 'DAPUR', divisi_nama: 'Dapur', tanggal_kerja: '2026-10-25', sel_lama: { kode: 'PAGI', nama: 'Pagi', mulai: '07:00', selesai: '16:00' }, sel_baru: { kode: 'SORE', nama: 'Sore', mulai: '14:00', selesai: '23:00' }, ref_pengajuan_id: null, simpan_id: 'save-1', diajukan_oleh: null, diajukan_at: null, diputus_oleh: null, diputus_at: null, catatan: null, berubah: 1 };
function mock(ditolak = false) {
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return new Response(JSON.stringify({ data: { lingkup: 'semua' } }));
    if (u.includes('/hris/kelola/divisi')) return new Response(JSON.stringify({ data: [{ id: 1, kode: 'DAPUR', nama: 'Dapur', jenis: 'shift' }] }));
    if (u.includes('/hris/kelola/roster/riwayat')) return new Response(JSON.stringify({ data: { event: [event], menunggu_hr: [] }, meta: { total: 1, page: 1, per_page: 100 } }));
    if (u.includes('/hris/kelola/roster/aktivitas')) return ditolak
      ? new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Admin HRIS saja.' } }), { status: 403 })
      : new Response(JSON.stringify({ data: { simpan: [item] }, meta: { total: 1, page: 1, per_page: 10 } }));
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Unknown' } }), { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><AktivitasRoster /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('AktivitasRoster', () => {
  it('membuka rincian berdasarkan id simpanan', async () => {
    mock();
    expect(await screen.findByText('Catatan: Penyesuaian akhir pekan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Buka rincian' }));
    expect(await screen.findByText('Andi')).toBeTruthy();
    expect(screen.getByText('Pagi · 07:00–16:00')).toBeTruthy();
    expect(screen.getByText('Sore · 14:00–23:00')).toBeTruthy();
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some((c) => String(c[0]).includes('simpan_id=save-1'))).toBe(true));
  });

  it('menampilkan pesan server saat akses ditolak', async () => {
    mock(true);
    expect(await screen.findByText('Admin HRIS saja.')).toBeTruthy();
  });
});
