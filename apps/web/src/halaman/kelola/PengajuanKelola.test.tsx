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
    throw new Error(`unexpected ${url}`);
  });
  (klien.halaman as Mock).mockResolvedValue({ data: [item], meta: { total: 1, page: 1, per_page: 20 } });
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
  const tombol = await screen.findAllByRole('button', { name: 'Lihat detail' });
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
    expect(await within(dialog as HTMLElement).findByText('Menunggu HR')).toBeTruthy();
    expect(await within(dialog as HTMLElement).findByText(/2 hari/)).toBeTruthy();
    expect(within(dialog as HTMLElement).getByText(/Kepala Bar/)).toBeTruthy();
    expect(within(dialog as HTMLElement).getByText(/silakan/)).toBeTruthy();
  });

  it('menawarkan semua pengajuan dengan pilihan status menunggu dan selesai', async () => {
    pasang();
    tampil();
    expect(await screen.findByRole('heading', { name: 'Semua pengajuan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /status pengajuan/i }));
    expect(await screen.findByRole('option', { name: 'Menunggu Kepala Divisi' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Menunggu HR' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Selesai · Disetujui' })).toBeTruthy();
  });

  it('mencari lintas halaman dan mengatur ulang halaman saat kueri berubah', async () => {
    pasang();
    const awal = Array.from({ length: 100 }, (_, i) => ({ ...item, id: `r${i}`, nama: `Kru ${i}`, alasan: 'pengajuan contoh' }));
    const target = { ...item, id: 'target', nama: 'Wandi Target', alasan: 'perjalanan dinas' };
    (klien.halaman as Mock).mockImplementation(async (url: string) => {
      const q = new URLSearchParams(url.slice(url.indexOf('?') + 1));
      const page = Number(q.get('page'));
      const perPage = Number(q.get('per_page'));
      if (perPage === 100) {
        return page === 1
          ? { data: awal, meta: { total: 101, page: 1, per_page: 100 } }
          : { data: [target], meta: { total: 101, page: 2, per_page: 100 } };
      }
      const offset = (page - 1) * 20;
      return { data: awal.slice(offset, offset + 20), meta: { total: 101, page, per_page: 20 } };
    });
    tampil();
    await screen.findAllByRole('button', { name: 'Lihat detail' });
    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    await waitFor(() => expect((klien.halaman as Mock).mock.calls.some(([url]) => String(url).includes('page=2&per_page=20'))).toBe(true));

    fireEvent.change(screen.getByRole('searchbox', { name: /cari nama atau alasan/i }), { target: { value: 'Wandi Target' } });
    expect((await screen.findAllByText('Wandi Target')).length).toBeGreaterThan(0);
    expect(screen.getByText('Total 1 pengajuan')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Sebelumnya' }) as HTMLButtonElement).disabled).toBe(true);
    expect((klien.halaman as Mock).mock.calls.some(([url]) => String(url).includes('page=2&per_page=100'))).toBe(true);
    expect((klien.halaman as Mock).mock.calls.some(([url]) => String(url).includes('q=Wandi'))).toBe(false);
  });

  it('status final hanya membuka detail, tanpa form putusan; pengajuan disetujui tetap dapat dibatalkan HR', async () => {
    pasang();
    const final = { ...item, status: 'DISETUJUI' };
    (klien.halaman as Mock).mockResolvedValue({ data: [final], meta: { total: 1, page: 1, per_page: 20 } });
    tampil();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat detail' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Detail pengajuan' });
    expect(within(dialog as HTMLElement).queryByRole('button', { name: 'Setujui' })).toBeNull();
    expect(within(dialog as HTMLElement).queryByRole('button', { name: 'Tolak' })).toBeNull();
    expect(within(dialog as HTMLElement).queryByLabelText(/nota/i)).toBeNull();
    expect(within(dialog as HTMLElement).getByRole('button', { name: 'Batalkan pengajuan' })).toBeTruthy();
    expect(within(dialog as HTMLElement).queryByText(/ID pengaju|versi data/)).toBeNull();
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
    await waitFor(() => expect(klien.halaman).toHaveBeenCalledTimes(2));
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
    await screen.findAllByRole('button', { name: 'Lihat detail' });
    const ambil = klien.halaman as Mock;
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
    await waitFor(() => expect(klien.halaman).toHaveBeenCalledTimes(2));
  });

  it('putusan yang sudah diputus menutup dialog dan menampilkan Sudah diputus', async () => {
    pasang();
    (klien.post as Mock).mockRejectedValueOnce(galat('already_decided', 'Sudah diputus.', 409));
    const dialog = await bukaDialog();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Setujui' }));
    expect(await screen.findByText('Sudah diputus. Daftar dimuat ulang.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Putuskan pengajuan' })).toBeNull());
    await waitFor(() => expect(klien.halaman).toHaveBeenCalledTimes(2));
  });

  it('batal HR yang ditolak server menampilkan pesan server dan dialog tetap terbuka', async () => {
    pasang();
    (klien.del as Mock).mockRejectedValueOnce(galat('forbidden', 'Hanya HRD yang boleh membatalkan.', 403));
    const dialog = await bukaDialog();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /batalkan/i }));
    const konfirm = await screen.findByRole('dialog', { name: /batalkan pengajuan/i });
    fireEvent.click(within(konfirm as HTMLElement).getByRole('button', { name: /ya, batalkan/i }));
    // Confirm closes on failure; server text surfaces in the still-open main dialog.
    expect(await screen.findByText('Hanya HRD yang boleh membatalkan.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /batalkan pengajuan/i })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Putuskan pengajuan' })).toBeTruthy();
  });

  it('tutup membuang draf: buka ulang bersih dan penjaga diam', async () => {
    pasang();
    tampil();
    const putuskan = async () => {
      const tombol = await screen.findAllByRole('button', { name: 'Lihat detail' });
      fireEvent.click(tombol[0] as HTMLElement);
      return screen.findByRole('dialog', { name: 'Putuskan pengajuan' });
    };

    // Dialog-local error must not leak onto the page after a user close.
    let dialog = await putuskan();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Tolak' }));
    expect(await within(dialog as HTMLElement).findByText(/penolakan wajib/i)).toBeTruthy();
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /^tutup$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Putuskan pengajuan' })).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();

    // Typed nota discarded via the guard: reopen starts clean...
    dialog = await putuskan();
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/nota/i), { target: { value: 'draf lama' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /^tutup$/i }));
    expect(await screen.findByRole('alertdialog', { name: /buang perubahan/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /buang perubahan/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Putuskan pengajuan' })).toBeNull());

    // ...so the guard stays silent on a fresh open.
    dialog = await putuskan();
    expect((within(dialog as HTMLElement).getByLabelText(/nota/i) as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /^tutup$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Putuskan pengajuan' })).toBeNull());
    expect(screen.queryByRole('alertdialog', { name: /buang perubahan/i })).toBeNull();
  });

  it('selalu meminta halaman: query memuat page dan per_page', async () => {
    pasang();
    tampil();
    await screen.findAllByRole('button', { name: 'Lihat detail' });
    const ambil = klien.halaman as Mock;
    expect(ambil).toHaveBeenCalledTimes(1);
    const url = String(ambil.mock.calls[0]?.[0]);
    expect(url).toContain('page=1');
    expect(url).toContain('per_page=20');
  });

  it('tombol Berikutnya memuat halaman 2', async () => {
    pasang();
    (klien.halaman as Mock).mockImplementation(async (url: string) => ({
      data: [item],
      meta: { total: 21, page: url.includes('page=2') ? 2 : 1, per_page: 20 },
    }));
    tampil();
    await screen.findAllByRole('button', { name: 'Lihat detail' });
    expect(screen.getByText(/total 21 pengajuan/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Sebelumnya' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    await waitFor(() => {
      const ambil = klien.halaman as Mock;
      expect(ambil.mock.calls.some((c) => String(c[0]).includes('page=2'))).toBe(true);
    });
  });

  it('dialog menulis Diputus oleh wakil, mewakili Kepala', async () => {
    pasang();
    (klien.halaman as Mock).mockResolvedValue({
      data: [{ ...item, head_oleh: 'Budi', tahapan: [{ id: 't1', urutan: 1, peran: 'KEPALA_DIVISI', status: 'DISETUJUI', oleh_id: 'u-budi', mewakili_id: 'u-arif', mewakili: 'Arif' }] }], meta: { total: 1, page: 1, per_page: 20 },
    });
    const dialog = await bukaDialog();
    expect(await within(dialog as HTMLElement).findByText('Diputus oleh Budi, mewakili Arif')).toBeTruthy();
  });

  it('kepala divisi melihat Menunggu keputusan HRD dan catatan bukti rahasia untuk izin tanpa_kepala', async () => {
    const izinSakit = {
      ...item,
      id: 'r-sakit',
      jenis: 'IZIN',
      izin_jenis_id: 'j-sakit',
      izin_jenis_nama: 'Sakit',
      alasan: 'Demam',
      status: 'MENUNGGU',
      head_oleh: '',
      head_nota: '',
      ada_lampiran: false,
      lampiran_nama: null,
      lampiran_url: null,
    };
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url === '/hris/me/today') return { siapa: { id: 'kepala1', nama: 'Kepala Bar' }, lingkup: 'divisi' };
      if (url === '/hris/izin-jenis') {
        return [{
          id: 'j-sakit',
          nama: 'Sakit',
          dibayar: true,
          batas_dibayar_hari: 3,
          tanpa_kepala: true,
          bukti_rahasia: true,
          bukti_galeri: true,
          mundur_koreksi: true,
          wajib_bukti: true,
          aktif: true,
          urutan: 1,
          berubah: 1,
        }];
      }
      throw new Error(`unexpected ${url}`);
    });
    (klien.halaman as Mock).mockResolvedValue({ data: [izinSakit], meta: { total: 1, page: 1, per_page: 20 } });

    tampil();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat detail' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'Detail pengajuan' });
    expect(await within(dialog as HTMLElement).findByText('Menunggu keputusan HRD.')).toBeTruthy();
    expect(within(dialog as HTMLElement).getByText('Bukti hanya bisa dibuka HR.')).toBeTruthy();
    expect(within(dialog as HTMLElement).queryByRole('button', { name: 'Setujui' })).toBeNull();
    expect(within(dialog as HTMLElement).queryByRole('button', { name: 'Tolak' })).toBeNull();
  });
});
