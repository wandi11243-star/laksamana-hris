import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArsipKandidat } from './ArsipKandidat';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn(), del: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {
    code = '';
    details = {};
  },
  klien: {
    get: vi.fn(),
    halaman: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    del: mocks.del,
  },
  pesanError: vi.fn((_code: string, message: string) => message),
}));

const kandidat = {
  id: 'kan-1',
  nama: 'Nadia Putri',
  hp_samar: '08•••••1234',
  domisili: 'Pekanbaru',
  catatan: 'Pernah bekerja di kafe',
  tag: ['Berpengalaman'],
  sumber_awal: 'WA',
  terakhir_aktif_at: 1794000000000,
  hapus_setelah: null,
  berubah: 3,
  jumlah_lamaran: 1,
  lamaran_terakhir: {
    posisi: 'Barista',
    tahap: 'DITOLAK' as const,
    tanggal: '2026-10-10',
  },
};
const detail = {
  ...kandidat,
  hp: '081234567890',
  email: 'nadia@example.test',
  lamaran: [
    {
      id: 'lam-1',
      lowongan_id: 'low-1',
      posisi: 'Barista',
      jenis_kerja: 'KARYAWAN' as const,
      lowongan_status: 'TUTUP',
      tahap: 'DITOLAK' as const,
      sumber: 'WA',
      dibuat: 1791590400000,
      berubah: 2,
    },
  ],
};
const settingsResult = {
  data: { rekrutmenRetensiBulan: 12, rekrutmenTag: ['Berpengalaman', 'Panggil lagi'] },
  isPending: false,
  isError: false,
};
const lowonganResult = { data: [], isPending: false, isError: false };
const detailResult = {
  data: detail,
  isPending: false,
  isError: false,
  refetch: vi.fn(),
};
const archiveResult = {
  data: {
    data: [kandidat],
    meta: { halaman: 1, per_halaman: 20, total: 1 },
  },
  isPending: false,
  isError: false,
};

function tampil() {
  mocks.useQueryAman.mockImplementation((key: string[]) => {
    if (key[0] === 'hris-settings') return settingsResult;
    if (key[0] === 'kelola-lowongan-semua') return lowonganResult;
    if (key[0] === 'hris-kandidat-detail') return detailResult;
    return archiveResult;
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ArsipKandidat />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ArsipKandidat', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('merender kandidat dan membuka filter arsip', () => {
    tampil();
    expect(screen.getByText('1 kandidat')).toBeTruthy();
    expect(screen.getByText('Nadia Putri')).toBeTruthy();
    expect(screen.getByText(/Barista/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    expect(screen.getByLabelText('Jenis kerja')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Jenis kerja'), {
      target: { value: 'PEKERJA_HARIAN' },
    });
    expect(
      (screen.getByLabelText('Jenis kerja') as HTMLSelectElement).value,
    ).toBe('PEKERJA_HARIAN');
  });

  it('mengaktifkan hapus hanya bila alasan diisi dan nama cocok', () => {
    tampil();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat kandidat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hapus kandidat' }));
    const tombolHapus = screen
      .getAllByRole('button', { name: 'Hapus kandidat' })
      .at(-1)!;
    expect((tombolHapus as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Alasan'), {
      target: { value: 'Data ganda' },
    });
    fireEvent.change(screen.getByLabelText(/Ketik nama kandidat/), {
      target: { value: 'Nadia Putri' },
    });
    expect((tombolHapus as HTMLButtonElement).disabled).toBe(false);
  });
});
