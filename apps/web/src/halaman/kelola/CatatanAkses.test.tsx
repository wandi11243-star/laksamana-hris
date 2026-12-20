import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatatanAkses, namaPerangkat } from './CatatanAkses';
import { PenyediaAuth } from '../../lib/auth';

const UA_HP = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const baris = [
  { waktu: new Date('2026-12-20T03:00:00Z').getTime(), oleh: 'Wandi', aksi: 'profil_karyawan', label: 'Membuka profil karyawan', tentang: 'u-sari', tentang_nama: 'Sari', jumlah: null, bulan: null, ip: '10.0.0.1', perangkat: UA_HP },
  { waktu: new Date('2026-12-20T02:00:00Z').getTime(), oleh: 'Wandi', aksi: 'unduh_bank', label: 'Mengunduh file transfer bank', tentang: '', tentang_nama: '', jumlah: null, bulan: '2026-11', ip: '10.0.0.1', perangkat: '' },
];

function mock(ditolak = false) {
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/hris/kelola/jejak-akses')) return ditolak
      ? new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Catatan akses data pribadi hanya untuk pemilik dan HR.' } }), { status: 403 })
      : new Response(JSON.stringify({ data: baris, meta: { page: 1, per_page: 25, total: 2 } }));
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Unknown' } }), { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><CatatanAkses /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('CatatanAkses', () => {
  it('menampilkan siapa membuka data siapa, dari perangkat apa', async () => {
    mock();
    const daftar = await screen.findByRole('list', { name: 'Catatan akses' });
    expect(within(daftar).getByText('Membuka profil karyawan')).toBeTruthy();
    expect(within(daftar).getByText('Sari')).toBeTruthy();
    expect(within(daftar).getByText('Bulan 2026-11')).toBeTruthy();
    expect(within(daftar).getAllByText(/Chrome di Android/).length).toBe(1);
  });

  it('menampilkan pesan server saat akses ditolak', async () => {
    mock(true);
    await waitFor(() => expect(screen.getByText('Catatan akses data pribadi hanya untuk pemilik dan HR.')).toBeTruthy());
  });

  it('mengenali perangkat dari user agent', () => {
    expect(namaPerangkat(UA_HP)).toBe('Chrome di Android');
    expect(namaPerangkat('')).toBe('Tidak diketahui');
  });
});
