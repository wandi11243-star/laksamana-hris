import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatatHasil } from './CatatHasil';

const mock = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {},
  klien: { post: mock.post },
  pesanError: (_code: string, message: string) => message,
}));
vi.mock('../../komponen/LembarBawah', () => ({
  LembarBawah: ({ children, terbuka }: { children: React.ReactNode; terbuka: boolean }) =>
    terbuka ? <div>{children}</div> : null,
}));

const jadwal = {
  id: 'w-1',
  lamaran_id: 'lam-1',
  jenis: 'WAWANCARA' as const,
  mulai_at: Date.parse('2026-11-10T03:00:00Z'),
  lokasi: 'Kedai',
  yang_dibawa: null,
  status: 'TERJADWAL' as const,
  wa_dibuka_at: null,
  kriteria: [{ label: 'Sikap', skor: null }],
  catatan: null,
  kesimpulan: null,
  dinilai_oleh: null,
  dinilai_at: null,
  batal_catatan: null,
  berubah: 1,
};

describe('CatatHasil', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('mengubah skor bintang dan label tombol sesuai kesimpulan', () => {
    render(<CatatHasil jadwal={jadwal} nama="Nadia" terbuka tutup={vi.fn()} tersimpan={vi.fn()} jadwalkanUlang={vi.fn()} tolak={vi.fn()} tawarkan={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sikap 4 dari 5' }));
    expect(screen.getByRole('button', { name: 'Sikap 4 dari 5' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Simpan & tawarkan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tidak lanjut' }));
    expect(screen.getByRole('button', { name: 'Simpan & tolak' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pertimbangkan' }));
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeTruthy();
  });

  it('menampilkan pilihan simpan saat kandidat tidak datang', () => {
    render(<CatatHasil jadwal={jadwal} nama="Nadia" terbuka tutup={vi.fn()} tersimpan={vi.fn()} jadwalkanUlang={vi.fn()} tolak={vi.fn()} tawarkan={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tidak datang' }));
    expect(screen.getByRole('button', { name: 'Simpan & jadwalkan ulang' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Simpan & tolak' })).toBeTruthy();
  });

  it('menolak kandidat dengan alasan saat kesimpulan Tidak lanjut disimpan', async () => {
    const tolak = vi.fn();
    mock.post.mockResolvedValue({});
    render(<CatatHasil jadwal={jadwal} nama="Nadia" terbuka tutup={vi.fn()} tersimpan={vi.fn()} jadwalkanUlang={vi.fn()} tolak={tolak} tawarkan={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tidak lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan & tolak' }));
    await waitFor(() => expect(tolak).toHaveBeenCalledWith('Tidak sesuai kebutuhan'));
  });
});
