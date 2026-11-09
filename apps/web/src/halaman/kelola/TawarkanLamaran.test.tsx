import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TawarkanLamaran } from './TawarkanLamaran';

const mock = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../lib/api', () => ({ ApiError: class extends Error {}, klien: { post: mock.post }, pesanError: (_code: string, message: string) => message }));
vi.mock('../../lib/unduh', () => ({ unduhTerlindungi: vi.fn() }));
vi.mock('../../komponen/LembarBawah', () => ({ LembarBawah: ({ children, terbuka }: { children: React.ReactNode; terbuka: boolean }) => terbuka ? <div>{children}</div> : null }));

const props = {
  id: 'lam-1', nama: 'Nadia Putri', posisi: 'Barista', jenisKerja: 'PEKERJA_HARIAN' as const,
  berubah: 2, penawaran: [], terbuka: true, tutup: vi.fn(), tersimpan: vi.fn(),
};

describe('TawarkanLamaran', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it('memformat rupiah, memilih satuan harian, dan mengirim pesan yang disunting', async () => {
    mock.post.mockImplementation((_path, body) => body ? Promise.resolve({ pesan: 'Pesan tawaran' }) : Promise.resolve({}));
    const { container } = render(<TawarkanLamaran {...props} />);
    const nominal = screen.getByLabelText('Upah');
    fireEvent.change(nominal, { target: { value: '1250000' } });
    expect(nominal).toHaveValue('1.250.000');
    expect(screen.getByRole('button', { name: 'Per hari' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.getByLabelText('Pesan WhatsApp')).toHaveValue('Pesan tawaran'));
    fireEvent.change(screen.getByLabelText('Pesan WhatsApp'), { target: { value: 'Pesan hasil edit' } });
    mock.post.mockResolvedValue({ penawaran: { id: 'pn-1', lamaran_id: 'lam-1', versi: 1, posisi: 'Barista', nominal: 1250000, satuan: 'HARI', tanggal_mulai: '2026-11-10', catatan: '', jawaban: 'MENUNGGU', jawaban_catatan: '', jawaban_at: null, berubah: 1 }, wa_url: 'https://wa.me/62812' });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan tanpa WA' }));
    await waitFor(() => expect(mock.post).toHaveBeenLastCalledWith('/hris/lamaran/lam-1/penawaran', expect.objectContaining({ nominal: 1250000, satuan: 'HARI', pesan: 'Pesan hasil edit' })));
    expect(container).toBeTruthy();
  });
});
