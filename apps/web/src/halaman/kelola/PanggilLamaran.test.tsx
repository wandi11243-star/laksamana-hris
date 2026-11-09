import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PanggilLamaran } from './PanggilLamaran';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  ApiError: class extends Error {
    code: string;
    constructor(code: string) {
      super(code);
      this.code = code;
    }
  },
}));
vi.mock('../../lib/api', () => ({
  ApiError: mocks.ApiError,
  klien: { get: vi.fn(), post: mocks.post },
  pesanError: (_code: string, message: string) => message,
}));
vi.mock('../../lib/query-aman', () => ({
  useQueryAman: () => ({ data: { rekrutmenLokasiWawancara: 'Ruang Rapat' } }),
}));
vi.mock('../../komponen/LembarBawah', () => ({
  LembarBawah: ({ children, terbuka }: { children: React.ReactNode; terbuka: boolean }) =>
    terbuka ? <div>{children}</div> : null,
}));

const props = {
  id: 'lam-1',
  nama: 'Nadia Putri',
  posisi: 'Barista',
  jenisKerja: 'KARYAWAN' as const,
  berubah: 3,
  terbuka: true,
  tutup: vi.fn(),
  tersimpan: vi.fn(),
};

describe('PanggilLamaran', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('mengisi pratinjau lalu mengirim teks yang disunting', async () => {
    mocks.post.mockResolvedValue({ pesan: 'Pesan otomatis' });
    render(<PanggilLamaran {...props} />);
    await waitFor(() =>
      expect(screen.getByLabelText('Pesan WhatsApp')).toHaveValue('Pesan otomatis'),
    );
    fireEvent.change(screen.getByLabelText('Pesan WhatsApp'), {
      target: { value: 'Pesan pilihan HR' },
    });
    mocks.post.mockResolvedValue({ wa_url: 'https://wa.me/62812' });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan tanpa WA' }));
    await waitFor(() => expect(mocks.post).toHaveBeenLastCalledWith(
      '/hris/lamaran/lam-1/wawancara',
      expect.objectContaining({ pesan: 'Pesan pilihan HR', buka_wa: false }),
    ));
  });

  it('menawarkan tautan lihat jadwal saat jadwal sudah ada', async () => {
    mocks.post.mockRejectedValue(new mocks.ApiError('jadwal_sudah_ada'));
    render(<PanggilLamaran {...props} lihatJadwal={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan tanpa WA' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lamaran ini sudah punya jadwal.',
    );
    expect(screen.getByRole('button', { name: 'Lihat jadwal' })).toBeTruthy();
  });
});
