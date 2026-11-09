import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LamaranBaris, Lowongan } from '@laksamana/api';
import { LamaranRekrutmen } from './LamaranRekrutmen';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {},
  klien: { halaman: vi.fn(), get: vi.fn(), post: vi.fn() },
  pesanError: vi.fn(),
}));

const row: LamaranBaris = {
  id: 'lam-1',
  kandidat_id: 'k-1',
  nama: 'Nadia Putri',
  lowongan_id: 'low-1',
  posisi: 'Barista',
  divisi: 'BAR',
  divisi_nama: 'Bar',
  jenis_kerja: 'KARYAWAN',
  tahap: 'BARU',
  sumber: 'WA',
  ada_cv: false,
  dibuat: new Date('2026-11-06T00:00:00+07:00').getTime(),
  berubah: 2,
};
const lowongan: Lowongan = {
  id: 'low-1',
  permintaan_id: 'req-1',
  posisi: 'Barista',
  jumlah: 2,
  kriteria: '',
  status: 'BUKA',
  berubah: 1,
  diterima: 1,
};
const response = {
  data: [row],
  meta: {
    total: 1,
    halaman: 1,
    ringkasan: {
      per_tahap: {
        BARU: 1,
        DISARING: 0,
        INTERVIEW: 0,
        DITAWARI: 0,
        DITERIMA: 0,
        DITOLAK: 0,
        MUNDUR: 0,
      },
      aktif: 1,
      selesai: 0,
    },
  },
};

function tampil() {
  mocks.useQueryAman.mockImplementation((key: string[]) =>
    key[0] === 'kelola-lowongan-semua' ? lowonganQuery : lamaranQuery,
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <LamaranRekrutmen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const lowonganQuery = { data: [lowongan], isPending: false, isError: false };
const lamaranQuery = { data: response, isPending: false, isError: false };

describe('LamaranRekrutmen', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('menampilkan kartu tindakan yang relevan, filter, dan lamaran', () => {
    tampil();
    expect(screen.getByText('Semua lowongan')).toBeTruthy();
    expect(screen.getAllByText('Barista').length).toBeGreaterThan(1);
    expect(screen.getByText('lamaran baru belum dicek')).toBeTruthy();
    expect(screen.queryByText(/perlu diajak wawancara/)).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: 'Nadia Putri' })
        .every(
          (link) =>
            link.getAttribute('href') === '/kelola/rekrutmen/lamaran/lam-1',
        ),
    ).toBe(true);
    expect(screen.getAllByText(/WhatsApp/).length).toBeGreaterThan(0);
    expect(screen.getByText('Barista', { selector: 'td' })).toBeTruthy();
    expect(screen.queryByLabelText('Wawancara hari ini')).toBeNull();
  });
});
