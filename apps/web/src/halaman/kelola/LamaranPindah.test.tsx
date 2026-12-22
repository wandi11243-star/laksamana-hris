import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LamaranBaris } from '@laksamana/api';
import { LamaranRekrutmen } from './LamaranRekrutmen';

// A dropped card: saved without asking, shown at once, put back when refused.

const m = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: () => ({ data: undefined, isPending: false, isError: false, refetch: async () => ({}) }) }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {
    constructor(public code: string, message: string, public details?: unknown) {
      super(message);
    }
  },
  klien: { halaman: vi.fn(), get: vi.fn(), post: m.post },
  pesanError: (_: string, teks: string) => teks,
}));
const kartu = { id: 'l1', nama: 'Gita', posisi: 'Barista', tahap: 'BARU', berubah: 3, aksi: 'SARING' } as LamaranBaris;
vi.mock('./PapanLamaran', () => ({
  PapanLamaran: ({ pindah }: { pindah: (l: LamaranBaris, ke: string) => void }) => (
    <>
      <button onClick={() => pindah(kartu, 'INTERVIEW')}>lepas</button>
      <button onClick={() => pindah(kartu, 'DITERIMA')}>terima</button>
    </>
  ),
}));

function tampil() {
  const qc = new QueryClient();
  for (const t of ['BARU', 'INTERVIEW', 'DITERIMA'])
    qc.setQueryData(['kelola-lamaran-papan', '', t], { data: t === 'BARU' ? [kartu] : [], meta: { total: t === 'BARU' ? 1 : 0 } });
  const segarkan = vi.spyOn(qc, 'invalidateQueries');
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <LamaranRekrutmen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const isi = (t: string) => qc.getQueryData<{ data: LamaranBaris[]; meta: { total: number } }>(['kelola-lamaran-papan', '', t])!;
  return { isi, segarkan };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Melepas kartu di papan', () => {
  it('langsung menyimpan tanpa bertanya dan kartunya langsung pindah kolom', async () => {
    let selesai = () => {};
    m.post.mockReturnValue(new Promise<void>((r) => { selesai = r; }));
    const { isi } = tampil();
    fireEvent.click(screen.getByText('lepas'));
    await waitFor(() => expect(m.post).toHaveBeenCalledWith('/hris/lamaran/l1/tahap', { tahap: 'INTERVIEW', berubah: 3 }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isi('BARU')).toMatchObject({ data: [], meta: { total: 0 } });
    expect(isi('INTERVIEW')).toMatchObject({ data: [{ id: 'l1', tahap: 'INTERVIEW' }], meta: { total: 1 } });
    selesai();
    expect(await screen.findByText('Gita dipindah ke Wawancara.')).toBeInTheDocument();
  });

  it('memuat ulang papan dan memberi tahu saat ditolak server', async () => {
    const { ApiError } = await import('../../lib/api');
    m.post.mockRejectedValue(new (ApiError as never as new (c: string, t: string) => Error)('conflict', 'Data ini baru saja diubah.'));
    const { segarkan } = tampil();
    fireEvent.click(screen.getByText('lepas'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Data ini baru saja diubah.');
    expect(segarkan).toHaveBeenCalledWith({ queryKey: ['kelola-lamaran-papan'] });
  });

  it('tetap bertanya saat kuota lowongan penuh', async () => {
    const { ApiError } = await import('../../lib/api');
    m.post.mockRejectedValue(new (ApiError as never as new (c: string, t: string, d: unknown) => Error)('kuota_penuh', 'x', { terisi: 2, jumlah: 2 }));
    tampil();
    fireEvent.click(screen.getByText('terima'));
    expect(await screen.findByRole('dialog', { name: 'Kuota lowongan penuh' })).toBeInTheDocument();
  });
});
