import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TambahLamaran } from './TambahLamaran';
import { PenyediaAuth } from '../../lib/auth';

const mock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {
    code: string;
    details: unknown;
    constructor(
      _status: number,
      body: { code: string; message: string; details?: unknown },
    ) {
      super(body.message);
      this.code = body.code;
      this.details = body.details;
    }
  },
  klien: { get: mock.get, post: mock.post },
  pesanError: (_code: string, message: string) => message,
  sesiMati: () => false,
}));
vi.mock('../../komponen/LembarBawah', () => ({
  LembarBawah: ({
    terbuka,
    children,
  }: {
    terbuka: boolean;
    children: React.ReactNode;
  }) => (terbuka ? <div role="dialog">{children}</div> : null),
}));

const lowongan = [
  {
    id: 'low-1',
    posisi: 'Barista',
    status: 'BUKA',
    berubah: 1,
    permintaan_id: 'p-1',
    kriteria: '',
  },
];
const arsip = [
  {
    id: 'kan-1',
    nama: 'Agus Setiawan',
    hp_samar: '0811 •••• 3210',
    lamaran_terakhir: { posisi: 'Kasir', tahap: 'BARU', tanggal: '2026-11-01' },
  },
];

function tampil(calon = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <PenyediaAuth>
          <TambahLamaran
            terbuka
            lowonganId={calon ? '' : 'low-1'}
            keDaftarCalon={calon}
            lowonganPilihan={lowongan}
            tutup={vi.fn()}
            selesai={vi.fn()}
          />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('TambahLamaran', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('menampilkan hasil pencarian dan tombol Pilih', async () => {
    mock.get.mockResolvedValue(arsip);
    tampil();
    fireEvent.change(screen.getByPlaceholderText('Cari nama atau nomor HP'), {
      target: { value: 'Agus' },
    });
    expect(await screen.findByText('Agus Setiawan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pilih' }));
    expect(screen.getByRole('heading', { name: /Agus Setiawan · 0811/ })).toBeTruthy();
  });

  it('menyimpan orang lama ke daftar calon tanpa lowongan', async () => {
    mock.get.mockResolvedValue(arsip);
    mock.post.mockResolvedValue({ id: 'lam-7' });
    tampil(true);
    fireEvent.change(screen.getByPlaceholderText('Cari nama atau nomor HP'), { target: { value: 'Agus' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Pilih' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan lamaran' }));
    await waitFor(() =>
      expect(mock.post).toHaveBeenCalledWith('/hris/rekrutmen/calon', expect.objectContaining({ sumber: 'ARSIP', ke_daftar_calon: true })),
    );
  });

  it('+ Orang baru mengisi nama dari pencarian', async () => {
    mock.get.mockResolvedValue([]);
    tampil();
    fireEvent.change(screen.getByPlaceholderText('Cari nama atau nomor HP'), {
      target: { value: 'Sari Putri' },
    });
    fireEvent.click(
      await screen.findByRole('button', {
        name: '+ Orang baru bernama "Sari Putri"',
      }),
    );
    expect(
      (screen.getByLabelText('Nama lengkap') as HTMLInputElement).value,
    ).toBe('Sari Putri');
  });

  it('memberi pilihan saat nomor HP sudah ada dan mengirim tetap_baru', async () => {
    mock.get.mockResolvedValue([]);
    const { ApiError } = await import('../../lib/api');
    mock.post.mockRejectedValueOnce(
      new ApiError(409, {
        code: 'hp_sudah_ada',
        message: 'Sudah ada',
        details: { kandidat: arsip[0] },
      }),
    );
    mock.post.mockResolvedValueOnce({ id: 'lam-2' });
    tampil();
    fireEvent.change(screen.getByPlaceholderText('Cari nama atau nomor HP'), {
      target: { value: 'Sari Putri' },
    });
    fireEvent.click(
      await screen.findByRole('button', {
        name: '+ Orang baru bernama "Sari Putri"',
      }),
    );
    fireEvent.change(screen.getByLabelText('Nomor HP'), {
      target: { value: '081234567890' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan lamaran' }));
    expect(
      await screen.findByText(/Nomor ini juga dipakai Agus Setiawan/),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Bukan, tetap buat baru' }),
    );
    await waitFor(() => expect(mock.post).toHaveBeenCalledTimes(2));
    expect(mock.post.mock.calls[1]?.[1]).toMatchObject({
      nama: 'Sari Putri',
      hp: '081234567890',
      tetap_baru: true,
    });
  });
});
