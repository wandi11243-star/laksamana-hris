import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KelolaJadwal } from './KelolaJadwal';

const mock = vi.hoisted(() => ({ patch: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/api', () => ({ ApiError: class extends Error {}, klien: { patch: mock.patch, post: mock.post }, pesanError: (_code: string, message: string) => message }));
vi.mock('../../komponen/LembarBawah', () => ({ LembarBawah: ({ children, terbuka }: { children: React.ReactNode; terbuka: boolean }) => terbuka ? <div>{children}</div> : null }));

const jadwal = { id: 'w-1', lamaran_id: 'lam-1', jenis: 'WAWANCARA' as const, mulai_at: Date.parse('2026-11-10T03:00:00Z'), lokasi: 'Kedai', yang_dibawa: 'CV', status: 'TERJADWAL' as const, wa_dibuka_at: null, kriteria: null, catatan: null, kesimpulan: null, dinilai_oleh: null, dinilai_at: null, batal_catatan: null, berubah: 3 };

describe('KelolaJadwal', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it('mengirim PATCH dan menampilkan aksi kirim perubahan', async () => {
    mock.patch.mockResolvedValue({ pesan: 'Jadwal baru', wa_url: 'https://wa.me/62812' });
    render(<KelolaJadwal jadwal={jadwal} muatUlang={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ubah jadwal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan jadwal' }));
    await waitFor(() => expect(mock.patch).toHaveBeenCalledWith('/hris/wawancara/w-1', expect.objectContaining({ tanggal: '2026-11-10', jam: '10:00', lokasi: 'Kedai', yang_dibawa: 'CV', berubah: 3 })));
    expect(await screen.findByRole('button', { name: 'Kirim perubahan via WhatsApp' })).toBeTruthy();
  });
});
