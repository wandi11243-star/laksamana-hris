import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { LembarPutusanKoreksi } from './PutuskanKoreksi';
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
  id: 'req-1', user_id: 'u-1', nama: 'Kru Uji', divisi: null,
  tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', status: 'MENUNGGU',
  diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null,
  alasan: 'Lupa clock-out', catatan: null, berubah: 2,
};

function tampil(pemeriksa: 'tim' | 'kelola' = 'tim') {
  render(<LembarPutusanKoreksi id="req-1" pemeriksa={pemeriksa} tutup={vi.fn()} segarkan={vi.fn()} />);
}

describe('LembarPutusanKoreksi', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('memakai detail dan putusan kepala secara eksplisit', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockResolvedValue(detail);
    kirim.mockResolvedValue({ ...detail, status: 'DISETUJUI' });
    tampil('tim');

    expect(await screen.findByRole('button', { name: 'Setujui' })).toBeTruthy();
    expect(ambil).toHaveBeenCalledWith('/hris/tim/persetujuan/koreksi-absen/req-1');
    expect(await screen.findByText(/menulis ketukan pulang 18:05/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tolak' }));
    expect(await screen.findByText(/wajib disertai catatan/i)).toBeTruthy();
    expect(kirim).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: /catatan/i }), { target: { value: 'Jam tidak cocok.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/tim/koreksi-absen/req-1/putuskan');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DISETUJUI', catatan: 'Jam tidak cocok.', berubah: 2 });
  });

  it('memuat dan memutus HR melalui jalur HR tanpa mencoba jalur kru', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockResolvedValue(detail);
    kirim.mockResolvedValue({ ...detail, status: 'DISETUJUI' });
    tampil('kelola');

    await screen.findByRole('button', { name: 'Setujui' });
    await waitFor(() => expect(ambil).toHaveBeenCalledTimes(1));
    expect(ambil).toHaveBeenCalledWith('/hris/kelola/koreksi-absen/req-1');

    fireEvent.click(screen.getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/kelola/koreksi-absen/req-1/putuskan');
  });

  it('galat muat berkode menampilkan pesan Indonesia', async () => {
    (klien.get as Mock).mockRejectedValueOnce(galat('tanpa_jadwal', 'Tanpa jadwal.'));
    tampil('tim');
    expect(await screen.findByText(/tanggal itu belum dijadwalkan/i)).toBeTruthy();
  });
});
