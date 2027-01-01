import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PengajuanTim } from './PengajuanTim';

const mocks = vi.hoisted(() => ({
  useQueryAman: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/today', () => ({ useToday: () => ({ data: {} }) }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {
    code = '';
    details = {};
  },
  klien: { get: vi.fn(), post: mocks.post, patch: mocks.patch },
  pesanError: vi.fn((_code: string, message: string) => message),
}));

/** The actions behind "Lainnya" of the only card on screen. */
async function pilihMenu(nama: string) {
  fireEvent.click(screen.getByRole('button', { name: /^Lainnya untuk/ }));
  fireEvent.click(await screen.findByRole('menuitem', { name: nama }));
}

describe('PengajuanTim', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('mengirim tolak_sisa saat pilihan ditandai', async () => {
    const lowongan = {
      id: 'low-1',
      permintaan_id: 'req-1',
      posisi: 'Barista',
      jumlah: 2,
      kriteria: '',
      status: 'BUKA',
      berubah: 4,
      diterima: 1,
      hitung: { BARU: 1, DISARING: 1, INTERVIEW: 0, DITAWARI: 1 },
    };
    mocks.useQueryAman.mockImplementation((key: string[]) =>
      key[0] === 'kelola-lowongan-semua'
        ? {
            data: [lowongan],
            isPending: false,
            isError: false,
            refetch: vi.fn(),
          }
        : { data: [], isPending: false, isError: false, refetch: vi.fn() },
    );
    mocks.post.mockResolvedValue({});
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <PengajuanTim />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await pilihMenu('Tutup lowongan');
    expect(
      await screen.findByText(/Tolak semua 3 lamaran yang masih berjalan/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Tutup lowongan' }).at(-1)!,
    );
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/lowongan/low-1/tutup', {
        berubah: 4,
        tolak_sisa: true,
      }),
    );
  });
  const terbit = {
    id: 'low-1',
    permintaan_id: 'req-1',
    posisi: 'Barista',
    jumlah: 2,
    kriteria: '',
    status: 'BUKA',
    berubah: 4,
    tampil: 'WEBSITE',
    slug: 'barista',
    url_publik: 'https://career.laksamanamuda.id/lowongan/barista',
  };
  const draf = {
    id: 'low-2',
    permintaan_id: 'req-2',
    posisi: 'Kasir',
    jumlah: 1,
    kriteria: '',
    status: 'DRAF',
    berubah: 5,
  };

  function tampil(lowongan: unknown[], permintaan: unknown[] = []) {
    mocks.useQueryAman.mockImplementation((key: string[]) => key[0] === 'kelola-permintaan' ? { data: permintaan, isPending: false, isError: false, refetch: vi.fn() } :
      key[0] === 'kelola-lowongan-semua'
        ? {
            data: lowongan,
            isPending: false,
            isError: false,
            refetch: vi.fn(),
          }
        : { data: [], isPending: false, isError: false, refetch: vi.fn() },
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <PengajuanTim />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('menduplikasi lowongan dan membuka draf yang baru dibuat', async () => {
    const draft = { ...draf, id: 'low-3', posisi: 'Kasir Salinan' };
    mocks.post.mockResolvedValue(draft);
    tampil([terbit]);
    await pilihMenu('Duplikat jadi draf baru');
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/hris/lowongan/low-1/duplikat', {}));
    expect(await screen.findByText(/“Kasir Salinan” berhasil dibuat/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Lengkapi lowongan' })).toBeTruthy();
  });

  it('menyalin link dengan penanda sumber dan membuka website tanpa penanda', async () => {
    const tulis = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: tulis },
      configurable: true,
    });
    tampil([terbit]);
    const jendela = vi.spyOn(window, 'open').mockReturnValue(null);
    await pilihMenu('Lihat di website');
    expect(jendela).toHaveBeenCalledWith('https://career.laksamanamuda.id/lowongan/barista', '_blank', 'noopener');
    fireEvent.change(screen.getByLabelText(/Bagikan link lewat/), {
      target: { value: 'ig' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salin link' }));
    await waitFor(() =>
      expect(tulis).toHaveBeenCalledWith(
        'https://career.laksamanamuda.id/lowongan/barista?dari=ig',
      ),
    );
    expect(await screen.findByText('Link disalin.')).toBeTruthy();
  });

  it('menampilkan yang menunggu, di Pipeline, diterima, dan asal pelamar', () => {
    tampil([{ ...terbit, tampil: 'LINK', menunggu: 7, diterima: 1, hitung: { BARU: 1, DISARING: 1, DITERIMA: 1 }, asal_hitung: { langsung: 8, wa: 2 } }]);
    expect(screen.getByRole('link', { name: '7 Calon menunggu' })).toHaveAttribute('href', '/kelola/rekrutmen/arsip?lowongan=low-1');
    expect(screen.getByRole('link', { name: '2 Di Pipeline' })).toHaveAttribute('href', '/kelola/rekrutmen/lamaran?lowongan=low-1');
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Yang melamar: 8 orang lewat link biasa, 2 orang lewat WhatsApp.')).toBeInTheDocument();
    expect(screen.getByText(/Hanya bisa dibuka lewat link/)).toBeInTheDocument();
  });

  it('menerbitkan draf dengan pilihan Hanya lewat link dan isian publik', async () => {
    mocks.patch.mockResolvedValue({ ...draf, berubah: 6 });
    mocks.post.mockResolvedValue({});
    tampil([draf]);
    fireEvent.click(screen.getByRole('button', { name: 'Lengkapi Kasir' }));
    fireEvent.change(await screen.findByLabelText('Tentang peran'), {
      target: { value: 'Menjaga kasir malam' },
    });
    fireEvent.change(screen.getByLabelText('Syarat wajib'), { target: { value: ' Lulusan IT ' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Malam' }));
    fireEvent.change(screen.getByLabelText('Usia minimal'), {
      target: { value: '18' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Terbitkan lowongan' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Hanya lewat link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terbitkan sekarang' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/lowongan/low-2/terbit', {
        berubah: 6,
        tampil: 'LINK',
      }),
    );
    expect(mocks.patch).toHaveBeenCalledWith(
      '/hris/lowongan/low-2',
      expect.objectContaining({
        tentang_peran: 'Menjaga kasir malam',
        syarat_wajib: 'Lulusan IT',
        waktu_kerja: ['MALAM'],
        usia_min: 18,
        berubah: 5,
      }),
    );
  });

  it('menolak usia minimal yang bukan angka sebelum menyimpan draf', async () => {
    tampil([draf]);
    fireEvent.click(screen.getByRole('button', { name: 'Lengkapi Kasir' }));
    fireEvent.change(await screen.findByLabelText('Usia minimal'), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan draf' }));
    expect(await screen.findByText(/Usia minimal berupa angka 1–99/)).toBeTruthy();
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('mengubah isian publik lowongan yang sudah terbit dan mengganti tampil', async () => {
    mocks.patch.mockResolvedValue({ ...terbit, berubah: 5 });
    tampil([terbit]);
    await pilihMenu('Ubah lowongan');
    fireEvent.click(await screen.findByRole('radio', { name: 'Hanya lewat link' }));
    fireEvent.change(screen.getByLabelText('Usia minimal'), {
      target: { value: '21' },
    });
    fireEvent.change(screen.getByLabelText('Kemampuan yang dicari'), { target: { value: ' Latte art ' } });
    fireEvent.change(screen.getByLabelText('Syarat wajib'), { target: { value: 'SMK' } });
    fireEvent.change(screen.getByLabelText('Kata kunci cocok (nilai 9)'), { target: { value: 'barista\n peracik kopi \n' } });
    fireEvent.change(screen.getByLabelText('Pendidikan minimal'), { target: { value: 'SMA/SMK' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Wajib berdomisili di kota ini' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith(
        '/hris/lowongan/low-1',
        expect.objectContaining({
          tampil: 'LINK', usia_min: 21, kriteria: 'Latte art', syarat_wajib: 'SMK', berubah: 4,
          saring: { kata_cocok: ['barista', 'peracik kopi'], kata_berkaitan: [], pendidikan_min: 'SMA/SMK', kota: 'Pekanbaru', wajib_domisili: true },
        }),
      ),
    );
  });

  it('memakai tabel di layar lebar, bisa diganti ke grid, dan mengingat pilihannya', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    tampil([terbit, draf, { ...draf, id: 'low-4', posisi: 'El Oasis - Kumpulan CV', kumpulan: true, menunggu: 9 }]);
    const baris = (nama: RegExp) => screen.getByRole('row', { name: nama });
    expect(baris(/^Kasir/)).toHaveTextContent('Kemampuan yang dicari, Tentang peran, Yang akan dikerjakan, Kualifikasi, Waktu kerja');
    expect(screen.queryByText('El Oasis - Kumpulan CV')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kumpulan CV 1' }));
    expect(screen.getByRole('link', { name: '9 calon menunggu untuk El Oasis - Kumpulan CV' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Belum selesai 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lainnya untuk Barista' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Bagikan link' }));
    expect(await screen.findByRole('button', { name: 'Salin link' })).toBeInTheDocument();
    cleanup();
    tampil([draf]);
    fireEvent.click(screen.getByRole('button', { name: 'Grid' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    cleanup();
    tampil([draf]);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText(/^Belum diisi: Kemampuan yang dicari/)).toBeInTheDocument();
  });

  it('menyatukan permintaan dan lowongannya jadi satu baris, yang perlu HR paling atas', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const minta = { jumlah: 1, jenis_kerja: 'KARYAWAN', berubah: 1, divisi: '1', divisi_nama: 'Bar' };
    tampil(
      [terbit, draf, { ...draf, id: 'low-5', permintaan_id: null, posisi: 'Salinan' }],
      [
        { ...minta, id: 'req-1', posisi: 'Barista', status: 'DISETUJUI', lowongan_status: 'BUKA' },
        { ...minta, id: 'req-2', posisi: 'Kasir', status: 'DISETUJUI', lowongan_status: 'DRAF' },
        { ...minta, id: 'req-3', posisi: 'Cook', status: 'MENUNGGU_HR', lowongan_status: null },
      ],
    );
    const isi = screen.getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(isi.map((t) => t?.match(/^(Cook|Kasir|Salinan|Barista)/)?.[0])).toEqual(['Cook', 'Kasir', 'Salinan', 'Barista']);
    expect(screen.getByRole('button', { name: 'Periksa Cook' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Draf 2' }));
    expect(screen.queryByText('Barista')).not.toBeInTheDocument();
  });

  it('membuka draf langsung dari detail permintaan', async () => {
    tampil([draf], [{ id: 'req-2', posisi: 'Kasir', jumlah: 1, jenis_kerja: 'KARYAWAN', berubah: 1, divisi: '1', status: 'DISETUJUI', lowongan_status: 'DRAF', kualifikasi: '' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Kasir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lengkapi lowongan' }));
    expect(await screen.findByRole('dialog', { name: 'Lengkapi lowongan' })).toBeInTheDocument();
  });

  it('memberi tahu isian yang kosong di formulir draf, dan berkurang saat diisi', async () => {
    tampil([draf]);
    fireEvent.click(screen.getByRole('button', { name: 'Lengkapi Kasir' }));
    expect(await screen.findByText(/Tanpa ini bot tidak bisa menilai CV/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Kemampuan yang dicari'), { target: { value: 'Pegang kas' } });
    expect(screen.queryByText(/Tanpa ini bot tidak bisa menilai CV/)).not.toBeInTheDocument();
    expect(screen.getByText(/Bagian ini kosong di website karir/)).toBeInTheDocument();
  });

  it('menanyakan sebelum membuang perubahan isian publik', async () => {
    tampil([terbit]);
    await pilihMenu('Ubah lowongan');
    fireEvent.change(await screen.findByLabelText('Tentang peran'), {
      target: { value: 'Teks baru' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Buang perubahan?' }),
    ).toBeTruthy();
    expect(mocks.patch).not.toHaveBeenCalled();
  });
});
