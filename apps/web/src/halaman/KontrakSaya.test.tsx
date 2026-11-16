import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { KontrakSaya } from './KontrakSaya';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';
import { bukaTerlindungi } from '../lib/unduh';

vi.mock('../lib/api', async (impor) => {
  const asli = await impor<typeof import('../lib/api')>();
  return { ...asli, klien: { get: vi.fn() } };
});
vi.mock('../lib/unduh', () => ({ bukaTerlindungi: vi.fn(async () => undefined) }));

const berkas = { nama: 'kontrak.pdf', mime: 'application/pdf', ukuran: 1000, url: '/api/v1/hris/me/kontrak/k2/berkas' };
const aktif = {
  id: 'k2', sumber: 'kontrak', jenis: 'PKWT', mulai: '2026-01-01', akhir: '2026-12-31', sisa_hari: 20, status: 'AKTIF',
  keputusan: null, diputus_at: null, berkas, dibatalkan_at: null,
};
const lama = {
  id: 'k1', sumber: 'kontrak', jenis: 'PROBATION', mulai: '2025-08-01', akhir: '2025-12-31', sisa_hari: -300, status: 'SELESAI',
  keputusan: 'DIPERPANJANG', diputus_at: null, berkas: null, dibatalkan_at: null,
};

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}><PenyediaAuth><KontrakSaya /></PenyediaAuth></QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Kontrak kerja kru', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('menampilkan kontrak saat ini, sisa hari, dan membuka berkasnya', async () => {
    (klien.get as Mock).mockResolvedValue([aktif, lama]);
    tampil();
    const bagian = await screen.findByRole('region', { name: 'Kontrak kerja' });
    expect(within(bagian).getByText('PKWT')).toBeTruthy();
    expect(within(bagian).getByText('Berakhir 20 hari lagi')).toBeTruthy();
    expect(klien.get).toHaveBeenCalledWith('/hris/me/kontrak');
    fireEvent.click(within(bagian).getByRole('button', { name: /Lihat berkas kontrak/ }));
    await waitFor(() => expect(bukaTerlindungi).toHaveBeenCalledWith(berkas.url, 'kontrak.pdf'));
  });

  it('kontrak lama diringkas dalam bagian yang bisa dibuka', async () => {
    (klien.get as Mock).mockResolvedValue([aktif, lama]);
    tampil();
    const ringkasan = await screen.findByText('Kontrak sebelumnya (1)');
    const detail = ringkasan.closest('details') as HTMLDetailsElement;
    expect(detail.open).toBe(false);
    expect(within(detail).getByText('Masa percobaan')).toBeTruthy();
  });

  it('tanpa berkas tidak ada tombol berkas dan tanpa catatan HR', async () => {
    (klien.get as Mock).mockResolvedValue([{ ...aktif, berkas: null }]);
    tampil();
    await screen.findByRole('region', { name: 'Kontrak kerja' });
    expect(screen.queryByRole('button', { name: /Lihat berkas/ })).toBeNull();
    expect(screen.queryByText(/Kontrak sebelumnya/)).toBeNull();
  });

  it('disembunyikan saat tidak ada kontrak', async () => {
    (klien.get as Mock).mockResolvedValue([]);
    tampil();
    await waitFor(() => expect(klien.get).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Kontrak kerja' })).toBeNull());
  });
});
