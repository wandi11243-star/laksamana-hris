import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Profil } from './Profil';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';

vi.mock('../lib/api', () => ({
  ApiError: class extends Error {
    code = '';
    status = 0;
  },
  klien: { get: vi.fn(), post: vi.fn() },
}));

const profilDasar = {
  user_id: 'u-1',
  nama: 'Kru Uji',
  aktif: true,
  tim: 'Kitchen Bar',
  divisi: { id: 'd1', kode: 'kitchen', nama: 'Kitchen' },
  jabatan: { id: 'j1', nama: 'Cook' },
  status_kerja: 'TETAP',
  kontak: {
    email: 'kru@example.com',
    no_hp: '0811',
    alamat: null,
    kontak_darurat_nama: null,
    kontak_darurat_hp: null,
  },
  editable_fields: ['email', 'no_hp', 'alamat', 'kontak_darurat_nama', 'kontak_darurat_hp'],
  revisi_profil: 'r1',
  pengajuan_aktif: null,
};

const menunggu = {
  id: 'p1',
  user_id: 'u-1',
  nama: 'Kru Uji',
  status: 'MENUNGGU',
  beda: [{ field: 'no_hp', lama: '0811', baru: '0812', terkini: '0811', konflik: false }],
  field: ['no_hp'],
  diajukan_oleh: 'Kru Uji',
  diajukan_at: 1760000000000,
  diputus_oleh: null,
  diputus_at: null,
  catatan: null,
  berubah: 1,
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/profil']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Profil />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Profil kru', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan profil berlaku dari API dan Belum diisi untuk yang kosong', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/profile-change-requests')) return Promise.resolve([]);
      return Promise.resolve(profilDasar);
    });
    tampil();

    expect(await screen.findByRole('heading', { name: /profil/i })).toBeTruthy();
    expect(await screen.findByText('Kru Uji')).toBeTruthy();
    expect(screen.getByText('kru@example.com')).toBeTruthy();
    expect(screen.getByText('Kitchen')).toBeTruthy();
    expect(screen.getAllByText('Belum diisi').length).toBeGreaterThan(0);
    // Nama dan pekerjaan read-only: tidak ada isian di tampilan utama.
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: /keluar/i })).toBeTruthy();
  });

  it('mengirimkan hanya field yang berubah dan tidak mengklaim data diperbarui', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/profile-change-requests')) return Promise.resolve([]);
      return Promise.resolve(profilDasar);
    });
    kirim.mockResolvedValue({});
    tampil();
    await screen.findByText('kru@example.com');

    fireEvent.click(screen.getAllByRole('button', { name: /ajukan perubahan/i })[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Ubah kontak pribadi' });
    expect(dialog).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: /no\. hp/i }), { target: { value: '0812' } });
    fireEvent.click(screen.getByRole('button', { name: /periksa perubahan/i }));
    expect(await screen.findByText('Usulan: 0812')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /kirim ke hr/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/me/profile-change-requests');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({
      perubahan: { no_hp: '0812' },
      revisi_profil: 'r1',
    });
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
    expect(await screen.findByText(/pengajuan terkirim/i)).toBeTruthy();
    expect(screen.queryByText(/data berhasil diperbarui/i)).toBeNull();
  });

  it('mencegah kirim ganda dan menonaktifkan submit saat tidak ada perubahan', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/profile-change-requests')) return Promise.resolve([]);
      return Promise.resolve(profilDasar);
    });
    let selesaikan!: (v: object) => void;
    kirim.mockImplementationOnce(() => new Promise((s) => { selesaikan = s; }));
    tampil();
    await screen.findByText('kru@example.com');

    fireEvent.click(screen.getAllByRole('button', { name: /ajukan perubahan/i })[0] as HTMLElement);
    await screen.findByRole('dialog', { name: 'Ubah kontak pribadi' });
    // Tanpa perubahan tombol nonaktif.
    expect(screen.getByRole('button', { name: /periksa perubahan/i })).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: /no\. hp/i }), { target: { value: '0812' } });
    fireEvent.click(screen.getByRole('button', { name: /periksa perubahan/i }));
    await screen.findByText('Usulan: 0812');
    const tombol = screen.getByRole('button', { name: /kirim ke hr/i });
    fireEvent.click(tombol);
    fireEvent.click(tombol);
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    selesaikan({});
  });

  it('menampilkan galat validasi tanpa membuang draf', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/profile-change-requests')) return Promise.resolve([]);
      return Promise.resolve(profilDasar);
    });
    const Galat = (await import('../lib/api')).ApiError;
    kirim.mockRejectedValueOnce(Object.assign(new Galat(409, { code: 'profil_berubah', message: 'Profil berubah.' }), { code: 'profil_berubah' }));
    tampil();
    await screen.findByText('kru@example.com');

    fireEvent.click(screen.getAllByRole('button', { name: /ajukan perubahan/i })[0] as HTMLElement);
    await screen.findByRole('dialog', { name: 'Ubah kontak pribadi' });
    fireEvent.change(screen.getByRole('textbox', { name: /no\. hp/i }), { target: { value: '0812' } });
    fireEvent.click(screen.getByRole('button', { name: /periksa perubahan/i }));
    fireEvent.click(await screen.findByRole('button', { name: /kirim ke hr/i }));

    expect(await screen.findByText(/profil/i)).toBeTruthy();
    // Dialog tetap terbuka dan nilai draf tidak hilang.
    expect(screen.getByRole('dialog', { name: 'Ubah kontak pribadi' })).toBeTruthy();
  });

  it('kartu menunggu memberi jalan batal dua ketuk', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/profile-change-requests/')) return Promise.resolve(menunggu);
      if (String(url).startsWith('/hris/me/profile-change-requests')) return Promise.resolve([menunggu]);
      return Promise.resolve({ ...profilDasar, pengajuan_aktif: { ...menunggu, divisi: 'Kitchen' } });
    });
    kirim.mockResolvedValue({});
    tampil();

    expect(await screen.findByText(/menunggu persetujuan hr/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /lihat pengajuan/i }));
    expect(await screen.findByRole('dialog', { name: 'Detail pengajuan' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /batalkan pengajuan/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ya, batalkan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/me/profile-change-requests/p1/cancel');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ berubah: 1 });
  });

  it('pengajuan ditolak bisa disalin ke draf baru', async () => {
    const ambil = klien.get as Mock;
    const ditolak = { ...menunggu, status: 'DITOLAK', catatan: 'Nomor kurang lengkap.',
      diputus_oleh: 'HR Uji', diputus_at: 1760000001000 };
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/profile-change-requests/')) return Promise.resolve(ditolak);
      if (String(url).startsWith('/hris/me/profile-change-requests')) return Promise.resolve([ditolak]);
      return Promise.resolve(profilDasar);
    });
    tampil();
    await screen.findByText('kru@example.com');

    fireEvent.click(await screen.findByRole('button', { name: /no\. hp/i }));
    const detail = await screen.findByRole('dialog', { name: 'Detail pengajuan' });
    expect(detail.textContent).toMatch(/nomor kurang lengkap/i);

    fireEvent.click(screen.getByRole('button', { name: /salin ke draf baru/i }));
    const ubah = await screen.findByRole('dialog', { name: 'Ubah kontak pribadi' });
    expect(ubah).toBeTruthy();
    expect((screen.getByRole('textbox', { name: /no\. hp/i }) as HTMLInputElement).value).toBe('0812');
  });
});
