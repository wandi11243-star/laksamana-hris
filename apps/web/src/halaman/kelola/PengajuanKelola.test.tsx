import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { PengajuanKelola } from './PengajuanKelola';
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

vi.mock('../../lib/unduh', () => ({
  unduhTerlindungi: vi.fn(),
}));

const item = {
  id: 'r1', user_id: 'u2', nama: 'Kru B', jenis: 'CUTI', tgl_mulai: '2026-10-28', tgl_selesai: '2026-10-29',
  hari: 2, alasan: 'acara keluarga', ada_lampiran: false, lampiran_nama: null, lampiran_url: null,
  status: 'MENUNGGU_HRD', head_oleh: 'Kepala Bar', head_nota: 'silakan', hrd_oleh: '', hrd_nota: '', berubah: 1,
};

function pasang(meId = 'hr1') {
  (klien.get as Mock).mockImplementation(async (url: string) => {
    if (url === '/hris/me/today') return { siapa: { id: meId, nama: 'HR Uji' }, lingkup: 'semua' };
    if (url.startsWith('/hris/requests')) return [item];
    throw new Error(`unexpected ${url}`);
  });
  (klien.post as Mock).mockResolvedValue({});
  (klien.del as Mock).mockResolvedValue({ ...item, status: 'DIBATALKAN' });
}

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'HR Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PengajuanKelola />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}

async function bukaDialog() {
  tampil();
  const tombol = await screen.findAllByRole('button', { name: 'Putuskan' });
  fireEvent.click(tombol[0] as HTMLElement);
  return screen.findByRole('dialog', { name: 'Putuskan pengajuan' });
}

describe('PengajuanKelola', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan hari dan pemutus di dialog', async () => {
    pasang();
    const dialog = await bukaDialog();
    expect(await within(dialog as HTMLElement).findByText(/2 hari/)).toBeTruthy();
    expect(within(dialog as HTMLElement).getByText(/Kepala Bar/)).toBeTruthy();
    expect(within(dialog as HTMLElement).getByText(/silakan/)).toBeTruthy();
  });

  it('HR melihat tombol batal dengan konfirmasi refund', async () => {
    pasang();
    const dialog = await bukaDialog();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /batalkan/i }));
    const konfirm = await screen.findByRole('dialog', { name: /batalkan pengajuan/i });
    expect(within(konfirm as HTMLElement).getByText(/refund/i)).toBeTruthy();
    expect(within(konfirm as HTMLElement).getByText(/sel.*jadwal|jadwal.*sel/i)).toBeTruthy();
    fireEvent.click(within(konfirm as HTMLElement).getByRole('button', { name: /ya, batalkan/i }));
    await waitFor(() => expect(klien.del).toHaveBeenCalledWith('/hris/requests/r1?berubah=1'));
    await waitFor(() => expect(klien.get).toHaveBeenCalledTimes(3));
  });

  it('mencegah putus-sendiri bila pengaju adalah diri sendiri', async () => {
    pasang('u2');
    const dialog = await bukaDialog();
    expect(await within(dialog as HTMLElement).findByText(/tidak bisa diputus sendiri/i)).toBeTruthy();
    expect((within(dialog as HTMLElement).getByRole('button', { name: 'Setujui' }) as HTMLButtonElement).disabled).toBe(true);
    expect((within(dialog as HTMLElement).getByRole('button', { name: 'Tolak' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('filter jenis diteruskan ke server', async () => {
    pasang();
    tampil();
    await screen.findAllByRole('button', { name: 'Putuskan' });
    const ambil = klien.get as Mock;
    const panggilJenis = async () => {
      fireEvent.click(screen.getByRole('button', { name: /jenis/i }));
      fireEvent.click(await screen.findByRole('option', { name: 'Cuti' }));
      await waitFor(() => expect(ambil.mock.calls.some((c) => String(c[0]).includes('jenis=CUTI'))).toBe(true));
    };
    await panggilJenis();
  });

  it('galat putusan berkode menampilkan pesan Indonesia', async () => {
    pasang();
    (klien.post as Mock).mockRejectedValueOnce(galat('saldo_kurang', 'Saldo habis.'));
    const dialog = await bukaDialog();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Setujui' }));
    expect(await within(dialog as HTMLElement).findByText(/saldo tidak cukup/i)).toBeTruthy();
  });

  it('putusan mengirim versi berubah yang dilihat', async () => {
    pasang();
    const dialog = await bukaDialog();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(klien.post).toHaveBeenCalledTimes(1));
    expect((klien.post as Mock).mock.calls[0]).toEqual(['/hris/requests/r1/decision', { status: 'DISETUJUI', nota: undefined, berubah: 1 }]);
  });

  it('putusan basi menutup dialog, menampilkan Sudah diputus, dan memuat ulang', async () => {
    pasang();
    (klien.post as Mock).mockRejectedValueOnce(galat('version_conflict', 'Basi.', 409));
    const dialog = await bukaDialog();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Setujui' }));
    expect(await screen.findByText(/sudah diputus/i)).toBeTruthy();
    await waitFor(() => expect(klien.get).toHaveBeenCalledTimes(3));
  });
});
