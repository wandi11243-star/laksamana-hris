import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BufferRekrutmen } from '@laksamana/api';
import { BufferKaryawan } from './BufferKaryawan';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/api', () => ({ klien: { get: vi.fn() } }));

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
  it('groups candidates by position with the total', () => {
    tampil({ data, isPending: false, isError: false });
    expect(screen.getByText('kandidat siap dipanggil', { exact: false })).toHaveTextContent('4 kandidat siap dipanggil');
    expect(screen.getByRole('heading', { name: /Barista/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Cook/ })).toBeInTheDocument();
  });

  it('shows why each candidate is there, the interviewer verdict and how long the data is kept', () => {
    tampil({ data, isPending: false, isError: false });
    const barista = screen.getByRole('region', { name: /Barista/ });
    expect(within(barista).getByText('Disarankan pewawancara')).toBeInTheDocument();
    expect(within(barista).getByText('Mundur sendiri')).toBeInTheDocument();
    expect(within(barista).getAllByText('Kuota penuh')).toHaveLength(2);
    expect(within(barista).getByText('Barista Berpengalaman')).toBeInTheDocument();
    expect(within(barista).getByText('Datanya disimpan sampai 30 Juni 2027.')).toBeInTheDocument();
    expect(screen.getByText('Perlu dipertimbangkan')).toBeInTheDocument();
  });

  it('links each candidate to the full list with the detail open', () => {
    tampil({ data, isPending: false, isError: false });
    const tautan = screen.getAllByRole('link', { name: 'Buka kandidat' });
    expect(tautan[0]).toHaveAttribute('href', '/kelola/rekrutmen/arsip?tampil=semua&kandidat=k1');
  });

  it('filters by position', () => {
    tampil({ data, isPending: false, isError: false });
    fireEvent.change(screen.getByLabelText('Pilih posisi'), { target: { value: 'Cook' } });
    expect(screen.queryByRole('heading', { name: /Barista/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Cook/ })).toBeInTheDocument();
  });

  it('explains an empty buffer, loading and failure', () => {
    tampil({ data: { kelompok: [], total: 0, retensi_bulan: 12 }, isPending: false, isError: false });
    expect(screen.getByText('Belum ada kandidat di buffer')).toBeInTheDocument();
    cleanup();
    tampil({ data: undefined, isPending: true, isError: false });
    expect(screen.getByRole('status')).toHaveTextContent('Memuat buffer karyawan');
    cleanup();
    tampil({ data: undefined, isPending: false, isError: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Buffer karyawan belum bisa dimuat');
  });
});
