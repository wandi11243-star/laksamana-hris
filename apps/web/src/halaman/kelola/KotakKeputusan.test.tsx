import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { KotakKeputusan } from './KotakKeputusan';
import { BerandaKelola } from './Beranda';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';
import { galat } from '../../lib/test-galat';

vi.mock('../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), halaman: vi.fn() },
    sesiMati: () => false,
  };
});

vi.mock('../../komponen/Peta', () => ({
  Peta: () => <div data-testid="peta" />,
}));

const absen = {
  id: 'p1', user_id: 'u1', nama: 'Kru A', divisi: 'bar', tanggal_kerja: '2026-10-20', arah: 'MASUK',
  waktu: 1_000, jam: '11:00', lokasi_id: null, jarak_m: 0, dalam_area: true, shift_kode: '',
  shift_mulai: '', shift_selesai: '', lintas_hari: false, shift_sumber: 'NONE', dalam_shift: false,
  skor_wajah: 0.2, wajah_ok: true, status: 'MENUNGGU', alasan_antrean: ['TANPA_SHIFT'],
  alasan_kru: 'dipanggil mendadak', diputus_oleh: '', diputus_at: 0, nota: '', berubah: 3,
  ada_foto: false, foto_url: null, telat_menit: 0, pulang_awal: false, kurang_menit: 0, curiga: [],
};

const cuti = {
  id: 'r1', user_id: 'u2', nama: 'Kru B', jenis: 'CUTI', tgl_mulai: '2026-10-28', tgl_selesai: '2026-10-29',
  hari: 2, alasan: 'acara keluarga', ada_lampiran: false, lampiran_nama: null, lampiran_url: null,
  status: 'MENUNGGU_HRD', head_oleh: 'Kepala Bar', head_nota: '', hrd_oleh: '', hrd_nota: '', berubah: 1,
  diajukan_at: 3_000,
};

const koreksi = {
  id: 'k1', user_id: 'u3', nama: 'Kru C', divisi: { kode: 'kitchen', nama: 'Kitchen' }, tanggal_kerja: '2026-10-21',
  arah: 'PULANG', jam: '23:05', status: 'MENUNGGU', diajukan_oleh: 'Kru C', diajukan_at: 5_000,
  diputus_oleh: null, diputus_at: null, berubah: 1,
};

function pasang({ absenGagal = false, saya = 'hr1' } = {}) {
  (klien.get as Mock).mockImplementation(async (url: string) => {
    if (url === '/hris/queue') {
      if (absenGagal) throw new Error('down');
      return [absen];
    }
    if (url.startsWith('/hris/requests')) return [cuti];
    if (url === '/hris/locations') return [];
    if (url === '/hris/me/today') return { siapa: { id: saya, nama: 'HR' } };
    throw new Error(`unexpected ${url}`);
  });
  (klien.halaman as Mock).mockImplementation(async (url: string) => {
    if (url.startsWith('/hris/kelola/koreksi-absen')) {
      return { data: [], meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [koreksi] } };
    }
    if (url.startsWith('/hris/kelola/roster/riwayat')) {
      return { data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 1 } };
    }
    if (url.startsWith('/hris/kelola/perubahan-profil')) {
      return { data: [], meta: { total: 0, page: 1, per_page: 100 } };
    }
    throw new Error(`unexpected ${url}`);
  });
  (klien.post as Mock).mockResolvedValue({});
}

function tampil(el: React.ReactElement, url = '/kelola/keputusan') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>{el}</PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Kotak keputusan', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('menggabungkan antrean, yang paling lama menunggu di atas', async () => {
    pasang();
    tampil(<KotakKeputusan />);
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(3));
    const nama = within(daftar).getAllByRole('button').map((b) => b.textContent ?? '');
    // Kru B diajukan_at 3_000: di tengah. Per tanggal mulai cuti (2026-10-28,
    // paling akhir) ia akan di bawah; ini membuktikan sort memakai diajukan_at.
    expect(nama[0]).toContain('Kru A');
    expect(nama[1]).toContain('Kru B');
    expect(nama[2]).toContain('Kru C');
    expect(screen.getByRole('button', { name: /^Semua\s*3$/ })).toBeTruthy();
  });

  it('cuti diurut per waktu pengajuan, bukan tanggal mulai cuti', async () => {
    const mulaiDini = { ...cuti, id: 'r-awal', nama: 'Kru Dini', tgl_mulai: '2026-10-20', tgl_selesai: '2026-10-20', diajukan_at: 9_000 };
    const mulaiAkhir = { ...cuti, id: 'r-akhir', nama: 'Kru Akhir', tgl_mulai: '2026-10-28', tgl_selesai: '2026-10-28', diajukan_at: 2_000 };
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url === '/hris/queue') return [];
      if (url.startsWith('/hris/requests')) return [mulaiDini, mulaiAkhir];
      if (url === '/hris/locations') return [];
      if (url === '/hris/me/today') return { siapa: { id: 'hr1', nama: 'HR' } };
      throw new Error(`unexpected ${url}`);
    });
    (klien.halaman as Mock).mockImplementation(async (url: string) => {
      if (url.startsWith('/hris/kelola/koreksi-absen')) {
        return { data: [], meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [] } };
      }
      if (url.startsWith('/hris/kelola/roster/riwayat')) {
        return { data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 1 } };
      }
      if (url.startsWith('/hris/kelola/perubahan-profil')) {
        return { data: [], meta: { total: 0, page: 1, per_page: 100 } };
      }
      throw new Error(`unexpected ${url}`);
    });
    tampil(<KotakKeputusan />);
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(2));
    const nama = within(daftar).getAllByRole('button').map((b) => b.textContent ?? '');
    // Kru Akhir mulai cuti lebih belakangan tapi mengajukan lebih dulu.
    expect(nama[0]).toContain('Kru Akhir');
    expect(nama[1]).toContain('Kru Dini');
  });

  it('menyetujui absen dari panel dengan versi yang dilihat', async () => {
    pasang();
    tampil(<KotakKeputusan />);
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByText('Tidak terjadwal')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Setujui absen' }));
    await waitFor(() => expect(klien.post).toHaveBeenCalledTimes(1));
    expect((klien.post as Mock).mock.calls[0]).toEqual(['/hris/punches/p1/decision', { status: 'VALID', nota: undefined, berubah: 3 }]);
    expect(await screen.findByText(/disetujui/)).toBeTruthy();
  });

  it('menolak tanpa catatan ditahan', async () => {
    pasang();
    tampil(<KotakKeputusan />);
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Tolak' }));
    expect(await within(panel).findByRole('alert')).toBeTruthy();
    expect(klien.post).not.toHaveBeenCalled();
  });

  it('tab Cuti hanya menampilkan pengajuan dan memutus langkah HRD', async () => {
    pasang();
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByText(/Sudah disetujui Kepala Divisi/)).toBeTruthy();
    fireEvent.change(within(panel).getByRole('textbox'), { target: { value: 'saldo cukup' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Setujui pengajuan' }));
    await waitFor(() => expect(klien.post).toHaveBeenCalledWith('/hris/requests/r1/decision', { status: 'DISETUJUI', nota: 'saldo cukup', berubah: 1 }));
  });

  it('panel pengajuan menampilkan hari dan head tanpa fetch saldo per baris', async () => {
    pasang();
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByText('2 hari')).toBeTruthy();
    expect(within(panel).getByText(/Kepala Bar/)).toBeTruthy();
    expect((klien.get as Mock).mock.calls.some(([url]) => String(url).startsWith('/hris/balances'))).toBe(false);
  });

  it('satu sumber gagal tidak menyembunyikan yang lain', async () => {
    pasang({ absenGagal: true });
    tampil(<KotakKeputusan />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Absen di luar ketentuan');
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(2));
  });

  it('galat putusan berkode menampilkan pesan Indonesia', async () => {
    pasang();
    (klien.post as Mock).mockRejectedValueOnce(galat('sudah_final', 'Sudah final.'));
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    fireEvent.change(within(panel).getByRole('textbox'), { target: { value: 'ok' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Setujui pengajuan' }));
    expect(await within(panel).findByText(/pengajuan ini sudah final/i)).toBeTruthy();
  });

  it('putusan pengajuan basi menampilkan Sudah diputus dan memuat ulang', async () => {
    pasang();
    (klien.post as Mock).mockRejectedValueOnce(galat('version_conflict', 'Basi.', 409));
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Setujui pengajuan' }));
    expect(await screen.findByText(/pengajuan ini sudah diputus/i)).toBeTruthy();
  });

  it('pengajuan sendiri dikunci dengan catatan, bukan 403 belakangan', async () => {
    pasang({ saya: 'u2' });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    const nota = await within(panel).findByRole('note');
    expect(nota.textContent).toContain('tidak bisa diputus sendiri');
    expect(within(panel).getByRole('button', { name: 'Setujui pengajuan' })).toBeDisabled();
    expect(within(panel).getByRole('button', { name: 'Tolak' })).toBeDisabled();
    expect(klien.post).not.toHaveBeenCalled();
  });

  it('label urut jujur: cuti per waktu pengajuan, bukan tanggal mulai', async () => {
    pasang();
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    expect(await screen.findByText('3 menunggu keputusan HR. Diurutkan per waktu pengajuan.')).toBeTruthy();
    cleanup();
    tampil(<KotakKeputusan />);
    expect(await screen.findByText('3 menunggu keputusan HR. Diurutkan per waktu pengajuan masing-masing antrean.')).toBeTruthy();
  });
});

describe('Beranda Kelola', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('menampilkan jumlah per jenis dan tautan ke kotak keputusan', async () => {
    pasang();
    tampil(<BerandaKelola />, '/kelola');
    expect(await screen.findByText('3 menunggu diperiksa.')).toBeTruthy();
    const tile = within(screen.getByRole('list', { name: 'Menunggu per jenis' })).getByRole('link', { name: /Koreksi absen/ });
    expect(tile.getAttribute('href')).toBe('/kelola/keputusan?jenis=koreksi');
    const baris = screen.getByRole('link', { name: /Kru A/ });
    expect(baris.getAttribute('href')).toBe('/kelola/keputusan?jenis=absen&id=p1');
  });
});
