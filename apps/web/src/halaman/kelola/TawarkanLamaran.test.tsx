import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TawarkanLamaran } from './TawarkanLamaran';

const mock = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));
vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {},
  klien: { post: mock.post, get: mock.get },
  pesanError: (_code: string, message: string) => message,
}));
vi.mock('../../lib/unduh', () => ({ unduhTerlindungi: vi.fn() }));
vi.mock('../../komponen/LembarBawah', () => ({
  LembarBawah: ({
    children,
    terbuka,
  }: {
    children: React.ReactNode;
    terbuka: boolean;
  }) => terbuka ? <div>{children}</div> : null,
}));

const props = {
  id: 'lam-1',
  nama: 'Nadia Putri',
  posisi: 'Barista',
  jenisKerja: 'PEKERJA_HARIAN' as const,
  berubah: 2,
  penawaran: [],
  terbuka: true,
  tutup: vi.fn(),
  tersimpan: vi.fn(),
};

describe('TawarkanLamaran', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('memformat rupiah, memilih satuan harian, dan mengirim pesan suntingan', async () => {
    mock.post.mockImplementation((_path, body) =>
      body ? Promise.resolve({ pesan: 'Pesan tawaran' }) : Promise.resolve({}),
    );
    const { container } = render(<TawarkanLamaran {...props} />);
    const nominal = screen.getByLabelText('Upah');
    fireEvent.change(nominal, { target: { value: '1250000' } });
    expect(nominal).toHaveValue('1.250.000');
    expect(screen.getByRole('button', { name: 'Per hari' }))
      .toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(screen.getByLabelText('Pesan WhatsApp'))
        .toHaveValue('Pesan tawaran');
    });
    fireEvent.change(screen.getByLabelText('Pesan WhatsApp'), {
      target: { value: 'Pesan hasil edit' },
    });
    mock.post.mockResolvedValue({
      penawaran: {
        id: 'pn-1',
        lamaran_id: 'lam-1',
        versi: 1,
        posisi: 'Barista',
        nominal: 1250000,
        satuan: 'HARI',
        tanggal_mulai: '2026-11-10',
        catatan: '',
        jawaban: 'MENUNGGU',
        jawaban_catatan: '',
        jawaban_at: null,
        berubah: 1,
      },
      wa_url: 'https://wa.me/62812',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan tanpa WA' }));
    await waitFor(() => {
      expect(mock.post).toHaveBeenLastCalledWith(
        '/hris/lamaran/lam-1/penawaran',
        expect.objectContaining({
          nominal: 1250000,
          satuan: 'HARI',
          pesan: 'Pesan hasil edit',
        }),
      );
    });
    expect(container).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Selesai' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Simpan tanpa WA' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Simpan & buka WhatsApp' })).toBeNull();
  });

  it('menyembunyikan petunjuk versi baru setelah penawaran berhasil disimpan', async () => {
    const menunggu = {
      id: 'pn-lama', lamaran_id: 'lam-1', versi: 1, posisi: 'Barista', nominal: 125000,
      satuan: 'HARI' as const, tanggal_mulai: '2026-11-10', catatan: null, jawaban: 'MENUNGGU' as const,
      jawaban_catatan: null, jawaban_at: null, berubah: 1, nomor_surat: null, rincian: null,
    };
    mock.post.mockImplementation((path: string) => Promise.resolve(path.endsWith('/pratinjau')
      ? { pesan: 'Pesan' }
      : { penawaran: { ...menunggu, id: 'pn-baru', versi: 2 }, wa_url: 'https://wa.me/62812' }));
    render(<TawarkanLamaran {...props} penawaran={[menunggu]} />);
    expect(screen.getByText('Menyimpan akan membuat versi baru.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan tanpa WA' }));
    await screen.findByRole('button', { name: 'Selesai' });
    expect(screen.queryByText('Menyimpan akan membuat versi baru.')).toBeNull();
  });

  it('mengisi komponen Karyawan dari setelan dan mengirim rincian', async () => {
    mock.get.mockResolvedValue({
      rekrutmenSuratPenawaran: {
        training_bulan: 2,
        kontrak_bulan: 10,
        waktu_kerja: '08.00–16.00',
        waktu_libur: 'Minggu',
        waktu_libur_kontrak: 'Minggu',
        komponen_training: ['Gaji Pokok', 'Uang Makan'],
        komponen_kontrak: [{ nama: 'Gaji Pokok' }],
      },
    });
    mock.post.mockImplementation((_path, body) =>
      body ? Promise.resolve({ pesan: 'Pesan' }) : Promise.resolve({}),
    );
    render(<TawarkanLamaran {...props} jenisKerja="KARYAWAN" />);
    await screen.findByDisplayValue('Uang Makan');
    fireEvent.change(
      within(screen.getByRole('region', { name: 'Periode training' }))
        .getByLabelText('Nominal Gaji Pokok'),
      { target: { value: '5000000' } },
    );
    fireEvent.change(screen.getByLabelText('Nominal Uang Makan'), {
      target: { value: '250000' },
    });
    expect(screen.getByText('Total: Rp 5.250.000')).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Periode training' }))
        .getByRole('button', { name: 'Tambah komponen' }),
    );
    expect(screen.getByLabelText('Nama komponen training 3')).toBeTruthy();
    mock.post.mockResolvedValue({
      penawaran: { id: 'pn-2', nomor_surat: '001/OL/HRD/LMB/XI/2026' },
      wa_url: 'https://wa.me/62812',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan tanpa WA' }));
    await waitFor(() => {
      expect(mock.post).toHaveBeenLastCalledWith(
        '/hris/lamaran/lam-1/penawaran',
        expect.objectContaining({
          nominal: 5000000,
          rincian: expect.objectContaining({
            training_bulan: 2,
            komponen_training: expect.arrayContaining([
              expect.objectContaining({ nama: 'Gaji Pokok', nominal: 5000000 }),
            ]),
          }),
        }),
      );
    });
  });

  it('tidak menampilkan rincian atau unduhan surat untuk Pekerja Harian', () => {
    render(<TawarkanLamaran {...props} />);
    expect(screen.queryByRole('region', { name: 'Periode training' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Periode kontrak' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Unduh surat penawaran (PDF)' }),
    ).toBeNull();
  });
});
