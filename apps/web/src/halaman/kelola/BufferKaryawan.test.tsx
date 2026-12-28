import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BufferRekrutmen } from '@laksamana/api';
import { BufferKaryawan } from './BufferKaryawan';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
const api = vi.hoisted(() => ({ put: vi.fn() }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {
    code = 'x';
  },
  klien: { get: vi.fn(), put: api.put },
  pesanError: (_c: string, m: string) => m,
}));

const kand = (id: string, nama: string, extra: object = {}) => ({
  id, nama, hp_samar: '0812-****-3456', domisili: 'Depok', tag: [], alasan: 'KUOTA' as const, kesimpulan: null,
  lamaran_id: `l-${id}`, terakhir_aktif_at: 1, hapus_setelah: null, ...extra,
});
const data: BufferRekrutmen = {
  total: 4,
  retensi_bulan: 12,
  kelompok: [
    {
      posisi: 'Barista', jenis_kerja: 'KARYAWAN', jumlah: 3,
      kandidat: [
        kand('k1', 'Budi', { kesimpulan: 'LANJUT', tag: ['Barista Berpengalaman'], hapus_setelah: '2027-06-30' }),
        kand('k2', 'Ani'),
        kand('k3', 'Cici', { alasan: 'MUNDUR' }),
      ],
    },
    { posisi: 'Cook', jenis_kerja: 'KARYAWAN', jumlah: 1, kandidat: [kand('k4', 'Hana', { kesimpulan: 'PERTIMBANGKAN' })] },
  ],
  stok: [
    { posisi: 'Cook', siap: 1, target: 3, dibutuhkan: true },
    { posisi: 'Barista', siap: 3, target: 2, dibutuhkan: false },
  ],
  di_bawah_target: 1,
};

function tampil(hasil: object) {
  mocks.useQueryAman.mockReturnValue(hasil);
  render(
    <MemoryRouter>
      <BufferKaryawan />
    </MemoryRouter>,
  );
}
afterEach(cleanup);

describe('BufferKaryawan', () => {
  it('shows stock against target per position and how many are short', () => {
    tampil({ data, isPending: false, isError: false });
    expect(screen.getByText('kandidat siap dipanggil', { exact: false })).toHaveTextContent('4 kandidat siap dipanggil');
    expect(screen.getByText('1 dari 2 jabatan masih di bawah target stok.')).toBeInTheDocument();
    const cook = screen.getByRole('button', { name: /Cook/ });
    expect(within(cook).getByText('sedang dibutuhkan')).toBeInTheDocument();
    expect(within(cook).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(within(cook).getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3');
  });

  it('lists every candidate with the reason, verdict and how long the data is kept', () => {
    tampil({ data, isPending: false, isError: false });
    expect(screen.getByRole('heading', { name: 'Semua kandidat buffer (4)' })).toBeInTheDocument();
    expect(screen.getByText('Disarankan pewawancara')).toBeInTheDocument();
    expect(screen.getByText('Mundur sendiri')).toBeInTheDocument();
    expect(screen.getAllByText('Kuota penuh')).toHaveLength(3);
    expect(screen.getByText('Barista Berpengalaman')).toBeInTheDocument();
    expect(screen.getByText('Datanya disimpan sampai 30 Juni 2027.')).toBeInTheDocument();
    expect(screen.getByText('Perlu dipertimbangkan')).toBeInTheDocument();
  });

  it('links Tarik to the full list with the candidate open', () => {
    tampil({ data, isPending: false, isError: false });
    expect(screen.getByRole('link', { name: 'Tarik Budi ke lowongan' })).toHaveAttribute(
      'href',
      '/kelola/rekrutmen/arsip?tampil=semua&kandidat=k1',
    );
  });

  it('filters the candidates by clicking a position, and clears the filter', () => {
    tampil({ data, isPending: false, isError: false });
    fireEvent.click(screen.getByRole('button', { name: /Cook/ }));
    expect(screen.getByRole('heading', { name: 'Cook (1)' })).toBeInTheDocument();
    expect(screen.queryByText('Budi')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan semua' }));
    expect(screen.getByText('Budi')).toBeInTheDocument();
  });

  it('saves the targets as a map and drops zero targets', async () => {
    api.put.mockResolvedValue({});
    tampil({ data: { ...data }, isPending: false, isError: false });
    fireEvent.click(screen.getByRole('button', { name: 'Atur target stok' }));
    fireEvent.change(await screen.findByLabelText('Target Cook'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Target Barista'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah jabatan' }));
    fireEvent.change(screen.getByLabelText('Nama jabatan baru 3'), { target: { value: 'Kasir' } });
    fireEvent.change(screen.getByLabelText('Target Kasir'), { target: { value: '1.500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan target' }));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith('/hris/settings', {
        data: { rekrutmenTargetBuffer: { Cook: 5, Kasir: 1500 } },
      }),
    );
  });

  it('explains an empty buffer, loading and failure', () => {
    tampil({ data: { kelompok: [], stok: [], total: 0, retensi_bulan: 12 }, isPending: false, isError: false });
    expect(screen.getByText('Belum ada kandidat di buffer')).toBeInTheDocument();
    expect(screen.getByText('Belum ada jabatan di buffer.')).toBeInTheDocument();
    cleanup();
    tampil({ data: undefined, isPending: true, isError: false });
    expect(screen.getByRole('status')).toHaveTextContent('Memuat buffer karyawan');
    cleanup();
    tampil({ data: undefined, isPending: false, isError: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Buffer karyawan belum bisa dimuat');
  });
});
