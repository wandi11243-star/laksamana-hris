import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { KotakKeputusan } from './KotakKeputusan';
import { BerandaKelola } from './Beranda';
import { ApiError, klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';
import { galat } from '../../lib/test-galat';
import * as unduhUtils from '../../lib/unduh';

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

function pasang({ absenGagal = false, saya = 'hr1', kosong = false, dw = {} as unknown, dadakan = 0, koreksiDw = 0 } = {}) {
  (klien.get as Mock).mockImplementation(async (url: string) => {
    // DW is its own module: `{}` stands for an account without DW access.
    if (url.startsWith('/dw/overview')) return dw;
    if (url === '/hris/kelola/keputusan/jumlah') return { total: dadakan + koreksiDw, dw_dadakan: dadakan, dw_koreksi: koreksiDw };
    if (url === '/hris/queue') {
      if (absenGagal) throw new Error('down');
      return kosong ? [] : [absen];
    }
    if (url.startsWith('/hris/lembur')) return [];
    if (url.startsWith('/hris/klaim')) return [];
    if (url === '/hris/locations') return [];
    if (url === '/hris/me/today') return { siapa: { id: saya, nama: 'HR' } };
    throw new Error(`unexpected ${url}`);
  });
  (klien.halaman as Mock).mockImplementation(async (url: string) => {
    if (url.startsWith('/hris/kelola/koreksi-absen')) {
      return { data: [], meta: { total: 0, page: 1, per_page: 1, menunggu_hr: kosong ? [] : [koreksi] } };
    }
    if (url.startsWith('/hris/kelola/roster/riwayat')) {
      return { data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 1 } };
    }
    if (url.startsWith('/hris/kelola/perubahan-profil')) {
      return { data: [], meta: { total: 0, page: 1, per_page: 100 } };
    }
    if (url.startsWith('/hris/requests')) {
      return { data: !kosong && url.includes('status=MENUNGGU_HRD') ? [cuti] : [], meta: undefined };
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
      if (url.startsWith('/hris/lembur')) return [];
      if (url.startsWith('/hris/klaim')) return [];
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
      if (url.startsWith('/hris/requests')) {
        return { data: url.includes('status=MENUNGGU_HRD') ? [mulaiDini, mulaiAkhir] : [], meta: undefined };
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

  it('memuat kedua tahap pengajuan dan mengikuti halaman lanjutan bila metadata tersedia', async () => {
    const menungguHead = { ...cuti, id: 'r-head', nama: 'Kru Kepala', status: 'MENUNGGU', diajukan_at: 2_000 };
    const lanjutan = { ...cuti, id: 'r2', nama: 'Kru Lanjutan', diajukan_at: 4_000 };
    const lanjutanHrd = { ...lanjutan, status: 'MENUNGGU_HRD' };
    pasang();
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
      const q = new URLSearchParams(url.slice(url.indexOf('?') + 1));
      if (q.get('status') === 'MENUNGGU' && q.get('page') === '1') {
        return { data: [menungguHead], meta: { total: 2, page: 1, per_page: 1 } };
      }
      if (q.get('status') === 'MENUNGGU' && q.get('page') === '2') {
        return { data: [lanjutan], meta: { total: 2, page: 2, per_page: 1 } };
      }
      if (q.get('status') === 'MENUNGGU_HRD') return { data: [cuti, lanjutanHrd], meta: { total: 2, page: 1, per_page: 100 } };
      throw new Error(`unexpected ${url}`);
    });

    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(3));
    expect(within(daftar).getByText('Tahap Kepala Divisi')).toBeTruthy();
    expect(within(daftar).getAllByText('Tahap HR')).toHaveLength(2);
    expect((klien.halaman as Mock).mock.calls.some(([url]) => {
      const q = new URLSearchParams(String(url).slice(String(url).indexOf('?') + 1));
      return q.get('status') === 'MENUNGGU' && q.get('page') === '2';
    })).toBe(true);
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

  it('bukti gambar dibuka di pratinjau terlindungi dan tetap punya aksi unduh', async () => {
    const lampiran = { ...cuti, ada_lampiran: true, lampiran_nama: 'surat.png', lampiran_url: '/hris/requests/r1/lampiran' };
    pasang();
    (klien.halaman as Mock).mockImplementation(async (url: string) => {
      if (url.startsWith('/hris/kelola/koreksi-absen')) return { data: [], meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [] } };
      if (url.startsWith('/hris/kelola/roster/riwayat')) return { data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 1 } };
      if (url.startsWith('/hris/kelola/perubahan-profil')) return { data: [], meta: { total: 0, page: 1, per_page: 100 } };
      if (url.startsWith('/hris/requests')) return { data: [lampiran], meta: undefined };
      throw new Error(`unexpected ${url}`);
    });
    vi.spyOn(unduhUtils, 'ambilBlobTerlindungi').mockResolvedValue(new Blob(['bukti'], { type: 'image/png' }));
    const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:surat');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Lihat bukti' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Bukti pengajuan surat.png' })).toBeTruthy();
    expect(url).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup foto' }));
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:surat'));
    expect(screen.getByRole('button', { name: 'Unduh bukti' })).toBeTruthy();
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

  it('filter hanya menyembunyikan pengajuan milik saya dan tidak mengaku tahu kewenangan', async () => {
    pasang({ saya: 'u2' });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(1));
    const filter = screen.getByRole('checkbox', { name: 'Sembunyikan cuti, izin, dan PH saya' });
    fireEvent.click(filter);
    expect(await screen.findByText(/tidak ada .*yang menunggu/i)).toBeTruthy();
    expect(screen.queryByText('Hanya yang bisa saya putus')).toBeNull();
  });

  it('membedakan antrean kosong dari hasil yang tidak lengkap karena gagal', async () => {
    pasang({ kosong: true });
    tampil(<KotakKeputusan />);
    expect((await screen.findAllByText('Tidak ada item yang menunggu keputusan.')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/semua sudah diputus/i)).toBeNull();

    cleanup();
    pasang({ kosong: true, absenGagal: true });
    tampil(<KotakKeputusan />);
    expect(await screen.findByText('Data keputusan belum lengkap.')).toBeTruthy();
    expect(screen.getByText(/daftar ini belum dapat dipastikan/i)).toBeTruthy();
    expect(screen.queryByText(/semua sudah diputus/i)).toBeNull();
  });

  it('label urut jujur: cuti per waktu pengajuan, bukan tanggal mulai', async () => {
    pasang();
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    expect(await screen.findByText(/3 item menunggu\. 1 pengajuan di tahap HR\. Diurutkan per waktu pengajuan\./)).toBeTruthy();
    cleanup();
    tampil(<KotakKeputusan />);
    expect(await screen.findByText(/3 item menunggu\. 1 pengajuan di tahap HR\. Diurutkan per waktu pengajuan masing-masing antrean\./)).toBeTruthy();
  });

  it('memutuskan lembur lewat /hr dan menolak jika catatan kosong', async () => {
    const lemburServer = {
      id: 'l1',
      tanggal: '2026-10-20',
      mulai: '18:00',
      selesai: '21:00',
      jam: 3,
      nominal: 30000,
      alasan: 'lembur event',
      user_id: 'u4',
      nama: 'Kru Lembur',
      status: 'MENUNGGU_HR',
      bulan_run: '2026-10',
      dispensasi: true,
    };
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url === '/hris/queue') return [];
      if (url.startsWith('/hris/lembur')) return [lemburServer];
      if (url.startsWith('/hris/klaim')) return [];
      if (url === '/hris/locations') return [];
      if (url === '/hris/me/today') return { siapa: { id: 'hr1', nama: 'HR' } };
      throw new Error(`unexpected ${url}`);
    });
    (klien.halaman as Mock).mockImplementation(async () => ({ data: [], meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [] } }));

    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=lembur');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByText(/Tahap HR/)).toBeTruthy();
    expect(within(panel).getByText('Dispensasi tanggal merah')).toBeTruthy();

    // Rejection without note is blocked
    fireEvent.click(within(panel).getByRole('button', { name: 'Tolak' }));
    expect(await within(panel).findByText(/Penolakan wajib disertai catatan/i)).toBeTruthy();
    expect(klien.post).not.toHaveBeenCalled();

    // Approval posts to /hris/lembur/l1/hr
    fireEvent.click(within(panel).getByRole('button', { name: /Setujui lembur/i }));
    await waitFor(() => {
      expect(klien.post).toHaveBeenCalledWith('/hris/lembur/l1/hr', { status: 'DISETUJUI' });
    });
  });

  it('galat 403 lembur atau klaim tidak merusak antrean lainnya', async () => {
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url.startsWith('/dw/overview')) return {};
      if (url === '/hris/queue') return [absen];
      if (url.startsWith('/hris/lembur')) throw new ApiError(403, { code: 'forbidden', message: 'Akses lembur dilarang' });
      if (url.startsWith('/hris/klaim')) throw new ApiError(403, { code: 'forbidden', message: 'Akses klaim dilarang' });
      if (url === '/hris/locations') return [];
      if (url === '/hris/me/today') return { siapa: { id: 'hr1', nama: 'HR' } };
      throw new Error(`unexpected ${url}`);
    });
    (klien.halaman as Mock).mockImplementation(async () => ({ data: [], meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [] } }));

    tampil(<KotakKeputusan />);
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(1));
    expect(within(daftar).getByText('Kru A')).toBeTruthy();
  });

  it('panel pengajuan menulis jejak wakil bila tahap Kepala diputus wakil', async () => {
    pasang();
    const asli = (klien.halaman as Mock).getMockImplementation()!;
    (klien.halaman as Mock).mockImplementation(async (url: string) => {
      const hasil = await asli(url);
      if (!url.startsWith('/hris/requests')) return hasil;
      return { ...hasil, data: hasil.data.map((p: object) => ({ ...p, head_oleh: 'Budi', tahapan: [{ id: 't1', urutan: 1, peran: 'KEPALA_DIVISI', status: 'DISETUJUI', oleh_id: 'u-budi', mewakili_id: 'u-arif', mewakili: 'Arif' }] })) };
    });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByText(/Diputus oleh Budi, mewakili Arif/)).toBeTruthy();
  });

  it('kepala divisi tidak melihat tombol putus untuk izin tanpa_kepala dan melihat catatan bukti rahasia', async () => {
    const izinSakit = {
      ...cuti,
      id: 'r-sakit',
      jenis: 'IZIN',
      izin_jenis_id: 'j-sakit',
      izin_jenis_nama: 'Sakit',
      alasan: 'Demam tinggi',
      status: 'MENUNGGU',
      head_oleh: '',
      ada_lampiran: false,
      lampiran_nama: null,
      lampiran_url: null,
    };
    const jenisSakit = {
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
    };
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url.startsWith('/dw/overview')) return {};
      if (url === '/hris/kelola/keputusan/jumlah') return { total: 0, dw_dadakan: 0, dw_koreksi: 0 };
      if (url === '/hris/queue') return [];
      if (url.startsWith('/hris/lembur')) return [];
      if (url.startsWith('/hris/klaim')) return [];
      if (url === '/hris/locations') return [];
      if (url === '/hris/izin-jenis') return [jenisSakit];
      if (url === '/hris/me/today') return { siapa: { id: 'kepala1', nama: 'Kepala Bar' }, lingkup: 'divisi' };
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
      if (url.startsWith('/hris/requests')) {
        const q = new URLSearchParams(url.slice(url.indexOf('?') + 1));
        return { data: q.get('status') === 'MENUNGGU' ? [izinSakit] : [], meta: undefined };
      }
      throw new Error(`unexpected ${url}`);
    });

    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByText('Menunggu keputusan HRD.')).toBeTruthy();
    expect(within(panel).getByText('Bukti hanya bisa dibuka HR.')).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: 'Setujui pengajuan' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Tolak' })).toBeNull();
    const daftar = screen.getByRole('region', { name: 'Daftar menunggu' });
    expect(within(daftar).getByText('Tahap HR')).toBeTruthy();
  });

  it('HR tetap bisa memutus izin tanpa_kepala dan mengunduh bukti rahasia', async () => {
    const izinSakit = {
      ...cuti,
      id: 'r-sakit',
      jenis: 'IZIN',
      izin_jenis_id: 'j-sakit',
      izin_jenis_nama: 'Sakit',
      alasan: 'Demam tinggi',
      status: 'MENUNGGU',
      head_oleh: '',
      ada_lampiran: true,
      lampiran_nama: 'surat-dokter.jpg',
      lampiran_url: '/hris/requests/r-sakit/lampiran',
    };
    const jenisSakit = {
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
    };
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url.startsWith('/dw/overview')) return {};
      if (url === '/hris/kelola/keputusan/jumlah') return { total: 0, dw_dadakan: 0, dw_koreksi: 0 };
      if (url === '/hris/queue') return [];
      if (url.startsWith('/hris/lembur')) return [];
      if (url.startsWith('/hris/klaim')) return [];
      if (url === '/hris/locations') return [];
      if (url === '/hris/izin-jenis') return [jenisSakit];
      if (url === '/hris/me/today') return { siapa: { id: 'hr1', nama: 'HR' }, lingkup: 'semua' };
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
      if (url.startsWith('/hris/requests')) {
        const q = new URLSearchParams(url.slice(url.indexOf('?') + 1));
        return { data: q.get('status') === 'MENUNGGU' ? [izinSakit] : [], meta: undefined };
      }
      throw new Error(`unexpected ${url}`);
    });

    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=pengajuan');
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    expect(await within(panel).findByRole('button', { name: 'Unduh bukti' })).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Setujui pengajuan' })).toBeEnabled();
    expect(within(panel).queryByText('Menunggu keputusan HRD.')).toBeNull();
    expect(within(panel).queryByText('Bukti hanya bisa dibuka HR.')).toBeNull();
  });
});

const dwHrd = {
  setting: { tarif: { 'Bar Helper': 100000 }, jamDasar: 6, tambahanPanjang: 20000 },
  pekerja: [{ id: 'DW1', nama: 'Rina', divisi: 'bar', posisi: 'Bar Helper', status: 'AKTIF', hp: '0812', terakhirKerja: '', kerjaBulanIni: 0 }],
  permintaan: [{ id: 'PM1', divisi: 'bar', tgl: '2099-01-02', m: '16:00', s: '23:00', posisi: 'Bar Helper', jumlah: 2, catatan: 'event', status: 'MENUNGGU', dibuatAt: 1, dibuatOleh: 'Kepala Bar', usulan: [] }],
  ajuan: [{ id: 'AJ1', dwId: 'DW1', tgl: '2099-01-03', m: '10:00', s: '18:00', divisi: 'bar', posisi: 'Bar Helper', catatan: '', status: 'MENUNGGU', dibuatAt: 2, dibuatOleh: 'Kepala Bar', hadir: '', permintaanId: '' }],
  peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HR', divisi: [] },
};

describe('Kotak keputusan, Pekerja harian', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('tanpa akses DW tab Pekerja harian tidak ada', async () => {
    pasang();
    tampil(<KotakKeputusan />);
    await screen.findByRole('region', { name: 'Daftar menunggu' });
    expect(screen.queryByRole('button', { name: /^DW/ })).toBeNull();
    expect(screen.queryByRole('option', { name: /Pekerja harian/ })).toBeNull();
  });

  it('HRD melihat permintaan dan ajuan DW yang menunggu, lalu menyetujui ajuan dan menolak dengan catatan', async () => {
    pasang({ dw: dwHrd });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=dw');
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    await waitFor(() => expect(within(daftar).getAllByRole('listitem')).toHaveLength(2));
    expect(within(daftar).getByText(/Minta 2 orang/)).toBeTruthy();
    fireEvent.click(within(daftar).getByText('Rina'));
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Tolak' }));
    expect(await within(panel).findByText('Penolakan wajib disertai catatan.')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Setujui penugasan' }));
    await waitFor(() => expect(klien.post).toHaveBeenCalledWith('/dw/assignments/AJ1/decision', { status: 'DISETUJUI', nota: '' }));
  });

  it('permintaan DW disetujui dengan menunjuk orang, bukan setuju polos', async () => {
    pasang({ dw: dwHrd });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=dw');
    const daftar = await screen.findByRole('region', { name: 'Daftar menunggu' });
    fireEvent.click(await within(daftar).findByText(/Minta 2 orang/));
    const panel = await screen.findByRole('region', { name: 'Detail keputusan' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Tunjuk orang' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(klien.post).not.toHaveBeenCalled();
  });

  it('DW dadakan: pesan dengan tautan ke antrean di tab Pekerja harian dan Semua, tidak di tab lain', async () => {
    pasang({ dw: dwHrd, dadakan: 3 });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=dw');
    const pesan = await screen.findByText(/3 DW absen tanpa penugasan dan perlu disahkan\./);
    expect(within(pesan).getByRole('link', { name: 'Buka daftar' })).toHaveAttribute('href', '/kelola/dw?tab=dadakan');
    fireEvent.change(screen.getByRole('combobox', { name: 'Pilih jenis keputusan' }), { target: { value: 'koreksi' } });
    await waitFor(() => expect(screen.queryByText(/DW absen tanpa penugasan/)).toBeNull());
  });

  it('koreksi absen DW: pesan dengan tautan ke tab Koreksi absen, tidak di tab lain', async () => {
    pasang({ dw: dwHrd, koreksiDw: 2 });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=dw');
    const pesan = await screen.findByText(/2 DW minta koreksi absen dan perlu diputuskan\./);
    expect(within(pesan).getByRole('link', { name: 'Buka daftar' })).toHaveAttribute('href', '/kelola/dw?tab=koreksi');
    fireEvent.change(screen.getByRole('combobox', { name: 'Pilih jenis keputusan' }), { target: { value: 'koreksi' } });
    await waitFor(() => expect(screen.queryByText(/DW minta koreksi absen/)).toBeNull());
  });

  it('tanpa DW dadakan tidak ada pesan', async () => {
    pasang({ dw: dwHrd });
    tampil(<KotakKeputusan />, '/kelola/keputusan?jenis=dw');
    await screen.findByRole('region', { name: 'Daftar menunggu' });
    expect(screen.queryByText(/DW absen tanpa penugasan/)).toBeNull();
  });

  it('kepala divisi tidak melihat antrean DW (hanya HRD yang memutus)', async () => {
    pasang({ dw: { ...dwHrd, peran: { ...dwHrd.peran, hrd: 0, head: 1, divisi: ['bar'] } } });
    tampil(<KotakKeputusan />);
    await screen.findByRole('region', { name: 'Daftar menunggu' }).catch(() => null);
    expect(screen.queryByText(/Minta 2 orang/)).toBeNull();
  });
});

describe('Beranda Kelola', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('menampilkan jumlah per jenis dan tautan ke kotak keputusan', async () => {
    pasang();
    tampil(<BerandaKelola />, '/kelola');
    expect(await screen.findByText(/3 item menunggu\./)).toBeTruthy();
    const tile = within(screen.getByRole('list', { name: 'Antrean keputusan per jenis' })).getByRole('link', { name: /Koreksi absen/ });
    expect(tile.getAttribute('href')).toBe('/kelola/keputusan?jenis=koreksi');
    const baris = screen.getByRole('link', { name: /Kru A/ });
    expect(baris.getAttribute('href')).toBe('/kelola/keputusan?jenis=absen&id=p1');
  });
});
