import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatatJawaban } from './CatatJawaban';

const mock = vi.hoisted(() => ({ post: vi.fn(), ApiError: class extends Error { code: string; details: unknown; constructor(code: string, details?: unknown) { super(code); this.code = code; this.details = details; } } }));
vi.mock('../../lib/api', () => ({ ApiError: mock.ApiError, klien: { post: mock.post }, pesanError: (_code: string, message: string) => message }));
vi.mock('../../komponen/LembarBawah', () => ({ LembarBawah: ({ children, terbuka, judul }: { children: React.ReactNode; terbuka: boolean; judul: string }) => terbuka ? <div role="dialog" aria-label={judul}><h2>{judul}</h2>{children}</div> : null }));

const penawaran = { id: 'pn-1', lamaran_id: 'lam-1', versi: 1, posisi: 'Barista', nominal: 4500000, satuan: 'BULAN' as const, tanggal_mulai: '2026-11-10', catatan: '', jawaban: 'MENUNGGU' as const, jawaban_catatan: '', jawaban_at: null, berubah: 4, nomor_surat: null, rincian: null };
const props = { nama: 'Nadia', jenisKerja: 'KARYAWAN' as const, penawaran, terbuka: true, tutup: vi.fn(), tersimpan: vi.fn(), onJadikan: vi.fn(), onMintaUbah: vi.fn() };

describe('CatatJawaban', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it('membuka lembar jawaban tanpa dialog konfirmasi atau kuota', () => {
    render(<CatatJawaban {...props} />);
    expect(screen.getByText('Jawaban Nadia')).toBeTruthy();
    expect(screen.queryByText('Catat Nadia menolak penawaran?')).toBeNull();
    expect(screen.queryByText('Kuota lowongan penuh')).toBeNull();
  });

  it('menampilkan ajakan konversi setelah menerima penawaran', async () => {
    mock.post.mockResolvedValue({ penawaran: { ...penawaran, jawaban: 'DITERIMA' }, tahap: 'DITERIMA' });
    render(<CatatJawaban {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Terima' }));
    expect(await screen.findByText('Nadia diterima. Jadikan karyawan sekarang?')).toBeTruthy();
  });

  it('meminta konfirmasi kuota penuh sebelum mengirim ulang', async () => {
    mock.post.mockRejectedValueOnce(new mock.ApiError('kuota_penuh', { terisi: 2, jumlah: 2 })).mockResolvedValueOnce({});
    render(<CatatJawaban {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Terima' }));
    expect(await screen.findByText(/sudah terisi 2 dari 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Terima dengan kuota penuh' }));
    await waitFor(() => expect(mock.post).toHaveBeenLastCalledWith('/hris/penawaran/pn-1/jawaban', expect.objectContaining({ jawaban: 'TERIMA', lewat_kuota: true, berubah: 4 })));
  });

  it('meminta konfirmasi sebelum mencatat penolakan', () => {
    render(<CatatJawaban {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    expect(screen.getByText('Lamaran jadi Mundur.')).toBeTruthy();
    expect(mock.post).not.toHaveBeenCalled();
  });

  it('konfirmasi tolak menggantikan isi lembar, bukan membuka dialog kedua', () => {
    render(<CatatJawaban {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Catat Nadia menolak penawaran?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(screen.getByRole('dialog', { name: 'Jawaban Nadia' })).toBeTruthy();
  });
});
