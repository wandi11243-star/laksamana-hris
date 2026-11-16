import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Persetujuan } from './Persetujuan';
import { ApiError, klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';
import { galat } from '../lib/test-galat';

vi.mock('../lib/api', async (impor) => {
  const asli = await impor<typeof import('../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn() },
    sesiMati: () => false,
  };
});

const antre = {
  ubah_shift: [{
    id: 'u1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
    tanggal_kerja: '2026-10-26', shift_lama_kode: 'PAGI', shift_baru_kode: 'MALAM', status: 'MENUNGGU',
    diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 1,
  }],
  koreksi: [{
    id: 'k1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
    tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', status: 'MENUNGGU',
    diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 2,
  }],
  pengajuan: [{
    id: 'p1', user_id: 'u-9', nama: 'Kru Uji', jenis: 'IZIN', tgl_mulai: '2026-10-26', tgl_selesai: '2026-10-26',
    hari: 1, alasan: 'Sakit', ada_lampiran: false, lampiran_nama: null, lampiran_url: null, status: 'MENUNGGU',
    head_oleh: '', head_nota: '', hrd_oleh: '', hrd_nota: '', berubah: 1,
  }],
};

const detailKoreksi = {
  id: 'k1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
  tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', status: 'MENUNGGU', alasan: 'Lupa clock-out',
  diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, catatan: null, berubah: 2,
};

const detailUbah = {
  id: 'u1', user_id: 'u-9', nama: 'Kru Uji', tanggal_kerja: '2026-10-26', status: 'MENUNGGU',
  diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 1,
  shift_lama: { kode: 'PAGI', nama: 'Pagi', mulai: '08:00', selesai: '17:00', blok: [{ mulai: '08:00', selesai: '17:00' }], libur: false, m: '08:00', s: '17:00', n: '' },
  shift_baru: { kode: 'MALAM', nama: 'Malam', mulai: '20:00', selesai: '05:00', blok: [{ mulai: '20:00', selesai: '05:00' }], libur: false, m: '', s: '', n: '' },
  terkini: { kode: 'PAGI', nama: 'Pagi', mulai: '08:00', selesai: '17:00', blok: [{ mulai: '08:00', selesai: '17:00' }], libur: false, m: '08:00', s: '17:00', n: '' },
  konflik: false, alasan: 'Acara keluarga', catatan: null,
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kepala Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/persetujuan']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Persetujuan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Persetujuan tim', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menolak tanpa catatan ditahan di klien, setuju mengirim seluruh patch', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'divisi' });
      if (String(url).startsWith('/hris/tim/persetujuan/ubah-shift/')) return Promise.resolve(detailUbah);
      if (String(url).startsWith('/hris/kelola/ubah-shift/') || String(url).startsWith('/hris/tim/ubah-shift/')) {
        return Promise.reject(new ApiError(403, { code: 'forbidden', message: 'Jalur detail tidak berwenang.' }));
      }
      return Promise.resolve(antre);
    });
    kirim.mockImplementation((url: string, body: { status: string }) =>
      Promise.resolve({ ...detailUbah, status: body.status }));
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click((await screen.findAllByRole('button', { name: /periksa/i }))[0] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /periksa ubah shift/i })).toBeTruthy();
    expect(await screen.findByText(/acara keluarga/i)).toBeTruthy();
    expect(ambil).toHaveBeenCalledWith('/hris/tim/persetujuan/ubah-shift/u1');
    expect(ambil.mock.calls.some((c) => String(c[0]) === '/hris/tim/ubah-shift/u1')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /^tolak$/i }));
    expect(await screen.findByText(/wajib disertai catatan/i)).toBeTruthy();
    expect(kirim).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: /catatan/i }), { target: { value: 'Butuh orang pagi.' } });
    fireEvent.click(screen.getByRole('button', { name: /^tolak$/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DITOLAK', catatan: 'Butuh orang pagi.', berubah: 1 });
  });

  it('meneruskan langkah kepala untuk cuti lewat endpoint lama', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'divisi' });
      return Promise.resolve(antre);
    });
    kirim.mockResolvedValue({});
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click((await screen.findAllByRole('button', { name: /periksa/i }))[2] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /putuskan tahap kepala/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /teruskan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/requests/p1/decision');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DISETUJUI', berubah: 1 });
  });

  it('putusan basi menampilkan pesan versi tanpa menutup lembar', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'divisi' });
      return Promise.resolve(antre);
    });
    kirim.mockRejectedValueOnce(galat('version_conflict', 'Basi.', 409));
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click((await screen.findAllByRole('button', { name: /periksa/i }))[2] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /putuskan tahap kepala/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /teruskan/i }));
    expect(await screen.findByText(/sudah diubah orang lain/i)).toBeTruthy();
    expect(await screen.findByRole('dialog', { name: /putuskan tahap kepala/i })).toBeTruthy();
  });

  it('menjelaskan IZIN dua tahap', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'divisi' });
      return Promise.resolve(antre);
    });
    kirim.mockResolvedValue({});
    tampil();

    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);
    fireEvent.click((await screen.findAllByRole('button', { name: /periksa/i }))[2] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /putuskan tahap kepala/i })).toBeTruthy();

    expect(await screen.findByText(/menunggu HRD/i)).toBeTruthy();
    expect(screen.queryByText(/langsung final/i)).toBeNull();
  });

  it('koreksi absen tampil dan dikirim ke endpoint koreksi', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'divisi' });
      if (String(url).startsWith('/hris/tim/persetujuan/koreksi-absen/')) return Promise.resolve(detailKoreksi);
      return Promise.resolve(antre);
    });
    kirim.mockImplementation((url: string, body: { status: string }) =>
      Promise.resolve({ ...detailKoreksi, status: body.status }));
    tampil();

    expect(await screen.findByText(/pulang 18:05/i)).toBeTruthy();
    const kartu = screen.getByText(/pulang 18:05/i).closest('li');
    fireEvent.click(within(kartu as HTMLElement).getByRole('button', { name: /periksa/i }));
    expect(await screen.findByRole('dialog', { name: /periksa koreksi absen/i })).toBeTruthy();
    expect(ambil).toHaveBeenCalledWith('/hris/tim/persetujuan/koreksi-absen/k1');

    fireEvent.click(screen.getByRole('button', { name: /^setujui$/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/tim/koreksi-absen/k1/putuskan');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'DISETUJUI', berubah: 2 });
  });

  it('kru biasa melihat penjelasan, bukan antrean', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'sendiri' });
      return Promise.resolve({ ubah_shift: [], koreksi: [], pengajuan: [] });
    });
    tampil();
    expect(await screen.findByText(/halaman ini untuk kepala divisi/i)).toBeTruthy();
    expect(await screen.findByText(/tidak ada yang menunggu/i)).toBeTruthy();
  });

  it('galat putusan berkode menampilkan pesan Indonesia', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'divisi' });
      if (String(url).startsWith('/hris/tim/persetujuan/koreksi-absen/')) return Promise.resolve(detailKoreksi);
      return Promise.resolve(antre);
    });
    kirim.mockRejectedValueOnce(galat('sudah_final', 'Sudah final.'));
    tampil();

    expect(await screen.findByText(/pulang 18:05/i)).toBeTruthy();
    const kartu = screen.getByText(/pulang 18:05/i).closest('li');
    fireEvent.click(within(kartu as HTMLElement).getByRole('button', { name: /periksa/i }));
    expect(await screen.findByRole('dialog', { name: /periksa koreksi absen/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^setujui$/i }));
    expect(await screen.findByText(/pengajuan ini sudah final/i)).toBeTruthy();
  });

  it('wakil melihat banner delegasi tanpa catatan "untuk kepala divisi"', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) {
        return Promise.resolve({
          lingkup: 'sendiri',
          mewakili: [{ divisi: 'bar', divisi_nama: 'Bar', kepala_nama: 'Arif', sampai: '2026-11-20' }],
        });
      }
      return Promise.resolve({ ubah_shift: [], koreksi: [], pengajuan: [] });
    });
    tampil();
    expect(await screen.findByText('Kamu mewakili Arif (Bar) sampai 20 November 2026.')).toBeTruthy();
    expect(screen.queryByText(/Halaman ini untuk kepala divisi/)).toBeNull();
  });

  it('kru biasa tidak melihat banner dan tetap dapat catatan kepala divisi', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ lingkup: 'sendiri', mewakili: [] });
      return Promise.resolve({ ubah_shift: [], koreksi: [], pengajuan: [] });
    });
    tampil();
    expect(await screen.findByText(/Halaman ini untuk kepala divisi/)).toBeTruthy();
    expect(screen.queryByText(/Kamu mewakili/)).toBeNull();
  });
});
