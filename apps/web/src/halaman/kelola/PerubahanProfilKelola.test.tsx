import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { PerubahanProfilKelola } from './PerubahanProfilKelola';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';

vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {
    code = '';
    status = 0;
  },
  klien: { get: vi.fn(), post: vi.fn(), halaman: vi.fn() },
}));

const antreSatu = {
  id: 'p1',
  user_id: 'u-1',
  nama: 'Kru Uji',
  divisi: 'Kitchen',
  status: 'MENUNGGU',
  field: ['no_hp', 'alamat'],
  diajukan_oleh: 'Kru Uji',
  diajukan_at: 1760000000000,
  diputus_oleh: null,
  diputus_at: null,
  berubah: 1,
};

const detailSatu = {
  ...antreSatu,
  beda: [
    { field: 'no_hp', lama: '0811', baru: '0812', terkini: '0811', konflik: false },
    { field: 'alamat', lama: 'Jl. Lama', baru: 'Jl. Baru', terkini: 'Jl. Lain', konflik: true },
  ],
  catatan: null,
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'HR Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/perubahan-profil']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PerubahanProfilKelola />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('PerubahanProfilKelola', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menyetujui seluruh patch dan menolak tanpa catatan ditahan', async () => {
    const halaman = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    halaman.mockResolvedValue({ data: [antreSatu], meta: { total: 1, page: 1, per_page: 20 } });
    ambil.mockImplementation((url: string) => {
      if (String(url) === '/hris/kelola/divisi') return Promise.resolve([]);
      return Promise.resolve(detailSatu);
    });
    kirim.mockImplementation((url: string, body: { status: string }) =>
      Promise.resolve({ ...detailSatu, status: body.status, catatan: body.status === 'DITOLAK' ? 'x' : null }));
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /periksa/i })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Periksa perubahan profil' });
    expect(dialog.textContent).toMatch(/nilai terkini berbeda/i);

    // Tolak tanpa catatan: ditahan di klien.
    fireEvent.click(screen.getByRole('button', { name: /^tolak$/i }));
    expect(await screen.findByText(/wajib disertai catatan/i)).toBeTruthy();
    expect(kirim).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: /catatan/i }), { target: { value: 'Belum lengkap.' } });
    fireEvent.click(screen.getByRole('button', { name: /^tolak$/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DITOLAK', catatan: 'Belum lengkap.', berubah: 1 });
  });

  it('setujui mengirim seluruh patch sekaligus', async () => {
    const halaman = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    halaman.mockResolvedValue({ data: [antreSatu], meta: { total: 1, page: 1, per_page: 20 } });
    ambil.mockResolvedValue(detailSatu);
    kirim.mockResolvedValue({ ...detailSatu, status: 'DISETUJUI' });
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /periksa/i })[0] as HTMLElement);
    await screen.findByRole('dialog', { name: 'Periksa perubahan profil' });

    fireEvent.click(screen.getByRole('button', { name: /setujui perubahan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/kelola/perubahan-profil/p1/decision');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DISETUJUI', berubah: 1 });
  });

  it('konflik 409 memuat ulang detail dan mempertahankan antrean', async () => {
    const halaman = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    halaman.mockResolvedValue({ data: [antreSatu], meta: { total: 1, page: 1, per_page: 20 } });
    ambil.mockResolvedValue(detailSatu);
    const Galat = (await import('../../lib/api')).ApiError;
    kirim.mockRejectedValueOnce(
      Object.assign(new Galat(409, { code: 'kontak_berubah', message: 'Kontak sudah berubah.' }), { code: 'kontak_berubah' }),
    );
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /periksa/i })[0] as HTMLElement);
    await screen.findByRole('dialog', { name: 'Periksa perubahan profil' });

    fireEvent.click(screen.getByRole('button', { name: /setujui perubahan/i }));
    expect(await screen.findByText(/kontak sudah berubah/i)).toBeTruthy();
    expect(kirim).toHaveBeenCalledTimes(1);
  });
});
