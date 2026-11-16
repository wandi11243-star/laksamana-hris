import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { DaftarPengajuan } from './DaftarPengajuan';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';
import { galat } from '../../lib/test-galat';

vi.mock('../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), del: vi.fn(), halaman: vi.fn() },
    sesiMati: () => false,
  };
});

const izin = {
  id: 'r1', user_id: 'u-kru', nama: 'Kru A', jenis: 'CUTI', tgl_mulai: '2026-10-28', tgl_selesai: '2026-10-29',
  hari: 2, alasan: 'acara keluarga', ada_lampiran: false, lampiran_nama: null, lampiran_url: null,
  status: 'MENUNGGU_HRD', head_oleh: '', head_nota: '', hrd_oleh: '', hrd_nota: '', berubah: 3,
};

function pasang() {
  (klien.get as Mock).mockImplementation(async (url: string) => {
    if (url === '/hris/requests') return [izin];
    if (url.startsWith('/hris/tim/ubah-shift')) return [];
    if (url.startsWith('/hris/tim/koreksi-absen')) return [];
    throw new Error(`unexpected ${url}`);
  });
  (klien.del as Mock).mockResolvedValue({ ...izin, status: 'DIBATALKAN' });
}

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru A');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <DaftarPengajuan />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}

describe('DaftarPengajuan', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('batal kru yang ditolak server menampilkan salahBatal dan baris tetap ada', async () => {
    pasang();
    (klien.del as Mock).mockRejectedValueOnce(galat('forbidden', 'Hanya pemilik yang boleh membatalkan.', 403));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Batalkan' }));
    // Confirm inside LembarBawah instead of the browser dialog.
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Batalkan' }));
    await waitFor(() => expect(klien.del).toHaveBeenCalledWith('/hris/requests/r1?berubah=3'));
    expect((await screen.findByRole('alert')).textContent).toBe('Hanya pemilik yang boleh membatalkan.');
    expect(screen.getByRole('heading', { name: 'Cuti' })).toBeTruthy();
  });

  it('durasi memakai hari_saldo, bukan jumlah hari kalender', async () => {
    pasang();
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url === '/hris/requests') return [{ ...izin, hari: 3, hari_saldo: 2 }];
      if (url.startsWith('/hris/tim/ubah-shift')) return [];
      if (url.startsWith('/hris/tim/koreksi-absen')) return [];
      throw new Error(`unexpected ${url}`);
    });
    tampil();
    expect(await screen.findByText('2 hari · acara keluarga')).toBeTruthy();
    expect(screen.queryByText('3 hari · acara keluarga')).toBeNull();
  });

  it('menulis siapa memutus dan Kepala yang diwakili bila wakil yang memutus', async () => {
    pasang();
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url === '/hris/requests') return [{ ...izin, head_oleh: 'Budi', tahapan: [{ id: 't1', urutan: 1, peran: 'KEPALA_DIVISI', status: 'DISETUJUI', oleh_id: 'u-budi', mewakili_id: 'u-arif', mewakili: 'Arif' }] }];
      if (url.startsWith('/hris/tim/')) return [];
      throw new Error(`unexpected ${url}`);
    });
    tampil();
    expect(await screen.findByText('Diputus oleh Budi, mewakili Arif')).toBeTruthy();
    expect(screen.queryByText('Diputus Budi')).toBeNull();
  });

  it('tanpa mewakili tetap menulis nama pemutus biasa', async () => {
    pasang();
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url === '/hris/requests') return [{ ...izin, head_oleh: 'Arif', tahapan: [] }];
      if (url.startsWith('/hris/tim/')) return [];
      throw new Error(`unexpected ${url}`);
    });
    tampil();
    expect(await screen.findByText('Diputus Arif')).toBeTruthy();
    expect(screen.queryByText(/mewakili/)).toBeNull();
  });
});
