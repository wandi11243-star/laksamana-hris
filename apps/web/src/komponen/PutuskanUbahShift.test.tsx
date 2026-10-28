import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { LembarPutusanUbah } from './PutuskanUbahShift';
import { klien } from '../lib/api';
import { galat } from '../lib/test-galat';

vi.mock('../lib/api', async (impor) => {
  const asli = await impor<typeof import('../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn() },
  };
});

const detail = {
  id: 'req-1', user_id: 'u-1', nama: 'Kru Uji',
  tanggal_kerja: '2026-10-26', status: 'MENUNGGU',
  diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 2,
  shift_lama: null, shift_baru: null, terkini: null, konflik: false, alasan: 'Keperluan keluarga', catatan: null,
};

function tampil(pemeriksa: 'tim' | 'kelola' = 'tim') {
  render(<LembarPutusanUbah id="req-1" pemeriksa={pemeriksa} tutup={vi.fn()} segarkan={vi.fn()} />);
}

describe('LembarPutusanUbah', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('memakai detail dan putusan kepala secara eksplisit dan menahan aksi penolakan saat penerapan berjalan', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockResolvedValue(detail);
    kirim.mockResolvedValue({ ...detail, status: 'APPLYING' });
    tampil('tim');

    expect(await screen.findByRole('button', { name: 'Setujui' })).toBeTruthy();
    expect(ambil).toHaveBeenCalledWith('/hris/tim/persetujuan/ubah-shift/req-1');
    fireEvent.click(screen.getByRole('button', { name: 'Setujui' }));

    expect(await screen.findByText('Sedang diterapkan')).toBeTruthy();
    expect(kirim).toHaveBeenCalledWith('/hris/tim/ubah-shift/req-1/putuskan', {
      status: 'DISETUJUI', berubah: 2,
    });
    expect(screen.queryByRole('button', { name: 'Tolak' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Lanjutkan penerapan' })).toBeTruthy();
  });

  it('memuat detail HR melalui jalur HR tanpa mencoba jalur kru', async () => {
    const ambil = klien.get as Mock;
    ambil.mockResolvedValue(detail);
    tampil('kelola');

    await screen.findByRole('button', { name: 'Setujui' });
    await waitFor(() => expect(ambil).toHaveBeenCalledTimes(1));
    expect(ambil).toHaveBeenCalledWith('/hris/kelola/ubah-shift/req-1');
  });

  it('galat muat berkode menampilkan pesan Indonesia', async () => {
    (klien.get as Mock).mockRejectedValueOnce(galat('sudah_diproses', 'Diproses.'));
    tampil('tim');
    expect(await screen.findByText(/hanya bisa dicoba terapkan ulang/i)).toBeTruthy();
  });
});
