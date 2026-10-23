import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { KoreksiAbsenKelola } from './KoreksiAbsenKelola';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';

vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {
    code = '';
    status = 0;
  },
  klien: { get: vi.fn(), post: vi.fn(), halaman: vi.fn() },
}));

const halaman = {
  data: [
    {
      id: 'k1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
      tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', status: 'MENUNGGU',
      diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 2,
    },
  ],
  meta: {
    total: 1, page: 1, per_page: 20,
    menunggu_hr: [
      {
        id: 'k1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
        tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', status: 'MENUNGGU',
        diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 2,
      },
    ],
  },
};

const detail = {
  id: 'k1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
  tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', status: 'MENUNGGU', alasan: 'Lupa clock-out',
  diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, catatan: null, berubah: 2,
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'HR Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/koreksi-absen']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <KoreksiAbsenKelola />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('KoreksiAbsenKelola', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan antrean pemutus HR dan memutus lewat jalur kelola', async () => {
    const hal = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    hal.mockResolvedValue(halaman);
    ambil.mockResolvedValue(detail);
    kirim.mockResolvedValue({ ...detail, status: 'DISETUJUI' });
    tampil();

    expect(await screen.findByText(/menunggu pemutus hr \(1\)/i)).toBeTruthy();
    const antre = screen.getByRole('region', { name: 'Menunggu pemutus HR' });
    fireEvent.click(within(antre).getByRole('button', { name: /periksa/i }));

    expect(await screen.findByRole('dialog', { name: /periksa koreksi absen/i })).toBeTruthy();
    expect(ambil).toHaveBeenCalledWith('/hris/kelola/koreksi-absen/k1');

    fireEvent.click(screen.getByRole('button', { name: /^setujui$/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/kelola/koreksi-absen/k1/putuskan');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DISETUJUI', berubah: 2 });
  });
});
