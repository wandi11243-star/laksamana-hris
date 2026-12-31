import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DetailLamaran } from './DetailLamaran';
import { PenyediaAuth } from '../../lib/auth';

const mock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  postAi: vi.fn(),
  patch: vi.fn(),
}));
vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {
    code: string;
    details: unknown;
    constructor(
      _status: number,
      body: { code: string; message: string; details?: unknown },
    ) {
      super(body.message);
      this.code = body.code;
      this.details = body.details;
    }
  },
  klien: { get: mock.get, post: mock.post, patch: mock.patch },
  klienAi: { post: mock.postAi },
  pesanError: (_code: string, message: string) => message,
  sesiMati: () => false,
}));
vi.mock('../../lib/unduh', () => ({ unduhTerlindungi: vi.fn(), bukaTerlindungi: vi.fn() }));

const detail = {
  id: 'lam-1',
  kandidat_id: 'kan-1',
  lowongan_id: 'low-1',
  posisi: 'Barista',
  divisi: 'FOH',
  jenis_kerja: 'KARYAWAN',
  lowongan_status: 'BUKA',
  tahap: 'DITAWARI',
  sumber: 'WA',
  catatan: '',
  alasan_tolak: null,
  alasan_catatan: null,
  ada_cv: false,
  cv_nama: null,
  dibuat: Date.parse('2026-11-06T00:00:00+07:00'),
  diputus_at: null,
  berubah: 3,
  kandidat: {
    id: 'kan-1',
    nama: 'Nadia Putri',
    hp_samar: '•••6789',
    domisili: 'Pekanbaru',
    catatan: null,
    tag: ['Berpengalaman'],
    sumber_awal: 'WA',
    terakhir_aktif_at: null,
    hapus_setelah: null,
    berubah: 1,
    hp: '+628123456789',
    email: 'nadia@example.test',
  },
  lamaran_lain: [],
  riwayat: [
    {
      dari: 'INTERVIEW',
      ke: 'DITAWARI',
      alasan: null,
      catatan: 'Wawancara selesai',
      oleh: 'Dina',
      waktu: Date.parse('2026-11-07T10:30:00+07:00'),
    },
    {
      dari: '',
      ke: 'BARU',
      alasan: null,
      catatan: null,
      oleh: 'Dina',
      waktu: Date.parse('2026-11-06T09:00:00+07:00'),
    },
  ],
};

function tampil() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <PenyediaAuth>
          <DetailLamaran id="lam-1" />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('DetailLamaran', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });
  it('tidak crash dan menampilkan HP kandidat', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/hris/settings' ? {} : detail),
    );
    tampil();
    expect(await screen.findByText('0812 3456 789')).toBeTruthy();
    expect(screen.getByText('Nadia Putri')).toBeTruthy();
  });
  it('menampilkan tindakan berikutnya, tautan WA, dan riwayat', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/hris/settings' ? {} : detail),
    );
    tampil();
    expect(
      await screen.findByRole('button', { name: 'Tandai diterima' }),
    ).toBeTruthy();
    const wa = screen.getByRole('link', { name: 'Hubungi via WhatsApp' });
    expect(wa.getAttribute('href')).toBe('https://wa.me/628123456789');
    expect(wa.getAttribute('target')).toBe('_blank');
    expect(screen.getByText('Wawancara selesai')).toBeTruthy();
    expect(screen.getByText('Lamaran dicatat')).toBeTruthy();
  });
  it('menampilkan label pilihan website, catatan, dan kisi pekerja harian', async () => {
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : {
      ...detail,
      jenis_kerja: 'PEKERJA_HARIAN',
      sumber: 'WEBSITE',
      formulir: { pengalaman_lama: 'SATU_TIGA', pengalaman: 'Pernah melayani tamu', kesiapan: 'SEGERA', ketersediaan: 'Fleksibel', ketersediaan_slot: ['SEN_PAGI', 'MIN_MALAM'] },
    }));
    tampil();
    expect(await screen.findByText('1–3 tahun')).toBeTruthy();
    expect(screen.getByText('Segera')).toBeTruthy();
    expect(screen.getByText('Pernah melayani tamu')).toBeTruthy();
    expect(screen.getByText('Fleksibel')).toBeTruthy();
    expect(screen.getByLabelText('Senin, pagi: tersedia')).toBeTruthy();
    expect(screen.getByLabelText('Minggu, malam: tersedia')).toBeTruthy();
  });

  it('menampilkan hasil Analisa CV tanpa tombol AI', async () => {
    const analisa = {
      cocok: [{ lowongan_id: 'low-1', posisi: 'Barista', buka: true, kelompok: 'PERLU_DICEK', skor: 55, usang: true, kriteria: [{ teks: 'Ramah', status: 'SEBAGIAN', kutipan: 'melayani tamu' }] }],
      ringkasan: 'Pernah bekerja di kafe.', kekuatan: [], perlu_digali: [], pertanyaan: [],
      model: 'uji', oleh: 'Dina', waktu: Date.parse('2026-12-29T10:00:00+07:00'), usang: false,
    };
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : { ...detail, ada_cv: true, analisa }));
    tampil();
    expect(await screen.findByText('Perlu dicek · 55')).toBeTruthy();
    expect(screen.getByText('Di CV: “melayani tamu”')).toBeTruthy();
    expect(screen.getByText(/Kriteria lowongan ini berubah/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Analisa/ })).toBeNull();
  });

  it('merinci kecocokan lowongan yang dilamar setelah HR menekan Analisa dengan AI', async () => {
    const lowongan = (id: string, posisi: string, skor: number) => ({
      lowongan_id: id, posisi, buka: true, kelompok: 'POTENSIAL', skor, usang: false,
      kriteria: [
        { teks: `Syarat ${posisi}`, status: 'TERPENUHI', kutipan: 'melayani tamu', wajib: true },
        { teks: `Tambahan ${posisi}`, status: 'SEBAGIAN', kutipan: 'kasir' },
      ],
    });
    const dasar = {
      ...detail, tahap: 'BARU', ada_cv: true, cv_terbaca: true, analisa: null as unknown,
      cocok: { persen: 11, ditemukan: ['ramah'], belum: ['booking'], rincian: [] },
    };
    let kini = dasar;
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : kini));
    mock.postAi.mockImplementation(() => {
      kini = { ...dasar, analisa: {
        cocok: [lowongan('low-2', 'Kasir', 90), lowongan('low-1', 'Barista', 75)], ringkasan: 'Pernah di kafe.', kekuatan: [], perlu_digali: [], pertanyaan: [],
        model: 'uji', oleh: 'Dina', waktu: Date.parse('2026-12-31T10:00:00+07:00'), usang: false,
      } };
      return Promise.resolve({});
    });
    tampil();
    expect(await screen.findByText('Kecocokan 11%')).toBeTruthy();
    expect(screen.getByText('Ditemukan di CV: ramah.')).toBeTruthy();
    const tombol = screen.getByRole('button', { name: 'Analisa dengan AI' }) as HTMLButtonElement;
    expect(tombol.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Kandidat setuju/ }));
    fireEvent.click(tombol);

    const kartu = within(screen.getByRole('region', { name: 'Lowongan yang dilamar' }));
    expect(await kartu.findByText('Potensial · 75')).toBeTruthy();
    expect(mock.postAi).toHaveBeenCalledWith('/hris/lamaran/lam-1/analisa', { lowongan_ids: ['low-1'], kandidat_setuju: true });
    expect(kartu.getByText('Dari 2 kriteria: 1 terpenuhi, 1 sebagian.')).toBeTruthy();
    expect(screen.queryByText('Kecocokan 11%')).toBeNull();
    expect(screen.getAllByText(/Syarat Barista/)).toHaveLength(1);
    expect(screen.getByText('Potensial · 90')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /Analisa/ })).toBeNull());
  });

  it('menampilkan pesan server saat analisa AI gagal, dan tidak menawarkannya bila lowongan tutup', async () => {
    const baris = { ...detail, tahap: 'BARU', ada_cv: true, cv_terbaca: true };
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : baris));
    const { ApiError } = await import('../../lib/api');
    mock.postAi.mockRejectedValue(new ApiError(503, { code: 'ai_gagal', message: 'Saldo AI habis.' } as never));
    tampil();
    fireEvent.click(await screen.findByRole('checkbox', { name: /Kandidat setuju/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Analisa dengan AI' }));
    expect(await screen.findByText('Saldo AI habis.')).toBeTruthy();

    cleanup();
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : { ...baris, lowongan_status: 'TUTUP' }));
    tampil();
    expect(await screen.findByText('Nadia Putri')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Analisa/ })).toBeNull();
  });

  it('membuka CV gambar sebagai gambar, bukan mengunduhnya sebagai PDF', async () => {
    const { bukaTerlindungi } = await import('../../lib/unduh');
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : {
      ...detail,
      ada_cv: true,
      cv_nama: 'cv-pelamar.jpg',
      cv_jenis: 'GAMBAR',
    }));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Buka foto CV/ }));
    await waitFor(() => expect(bukaTerlindungi).toHaveBeenCalledWith('/hris/lamaran/lam-1/cv', 'cv-pelamar.jpg'));
  });

  it('membuka dialog kuota setelah server menolak keputusan diterima', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/hris/settings' ? {} : detail),
    );
    const { ApiError } = await import('../../lib/api');
    mock.post.mockRejectedValue(
      new ApiError(409, {
        code: 'kuota_penuh',
        message: 'Kuota penuh',
        details: { terisi: 2, jumlah: 2 },
      }),
    );
    tampil();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Tandai diterima' }),
    );
    await waitFor(() =>
      expect(screen.getByText(/sudah terisi 2 dari 2/)).toBeTruthy(),
    );
    expect(screen.getByRole('button', { name: 'Tetap terima' })).toBeTruthy();
  });
  it('menyaring lamaran baru dari tombol utama', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/hris/settings' ? {} : { ...detail, tahap: 'BARU', aksi: 'SARING' }),
    );
    mock.post.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Lanjut ke Disaring' }));
    await waitFor(() =>
      expect(mock.post).toHaveBeenCalledWith(
        `/hris/lamaran/${detail.id}/tahap`,
        expect.objectContaining({ tahap: 'DISARING' }),
      ),
    );
  });
  it('memasukkan calon yang menunggu ke Pipeline tanpa analisa AI', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/hris/settings' ? {} : { ...detail, tahap: 'PRASELEKSI', aksi: null }),
    );
    mock.post.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Masukkan ke Pipeline' }));
    expect(screen.queryByRole('button', { name: 'Pindah tahap' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(mock.post).toHaveBeenCalledWith(`/hris/lamaran/${detail.id}/tahap`, { tahap: 'BARU', berubah: 3 }),
    );
  });
  it('meminta lowongan sebelum calon tanpa lowongan masuk Pipeline', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/hris/settings'
          ? {}
          : path.startsWith('/hris/lowongan')
            ? [{ id: 'low-2', posisi: 'Kasir', status: 'BUKA' }, { id: 'low-3', posisi: 'Cook Lama', status: 'TUTUP' }]
            : { ...detail, tahap: 'PRASELEKSI', aksi: null, lowongan_id: null, posisi: null, divisi: null, jenis_kerja: null, lowongan_status: null },
      ),
    );
    mock.post.mockResolvedValue({});
    tampil();
    const pilih = await screen.findByLabelText('Pilih lowongan');
    expect(screen.queryByRole('option', { name: 'Cook Lama' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Masukkan ke Pipeline' })).toBeDisabled();
    fireEvent.change(pilih, { target: { value: 'low-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Masukkan ke Pipeline' }));
    await waitFor(() =>
      expect(mock.post).toHaveBeenCalledWith(`/hris/lamaran/${detail.id}/tahap`, { tahap: 'BARU', berubah: 3, lowongan_id: 'low-2' }),
    );
  });
  it('menyimpan kandidat ke arsip setelah konfirmasi', async () => {
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : detail));
    mock.post.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan ke arsip' }));
    expect(mock.post).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog', { name: 'Simpan Nadia Putri ke arsip?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan ke arsip' }));
    await waitFor(() =>
      expect(mock.post).toHaveBeenCalledWith('/hris/lamaran/lam-1/tahap', {
        tahap: 'DITOLAK',
        berubah: 3,
        alasan: 'Disimpan ke buffer',
        catatan: '',
      }),
    );
  });
  it('menampilkan kecocokan per bagian serta pendidikan dan pengalaman dari CV', async () => {
    mock.get.mockImplementation((path: string) => Promise.resolve(path === '/hris/settings' ? {} : {
      ...detail,
      cocok: { persen: 65, ditemukan: [], belum: ['upselling'], rincian: [{ bagian: 'POSISI', persen: 100 }, { bagian: 'KEAHLIAN', persen: 30 }] },
      profil_cv: { pendidikan: 'SMA/SMK', pengalaman_tahun: 0 },
    }));
    tampil();
    expect(await screen.findByText('Kecocokan 65%')).toBeTruthy();
    expect(screen.getByText('Posisi')).toBeTruthy();
    expect(screen.getByText('30%')).toBeTruthy();
    expect(screen.getByText('SMA/SMK')).toBeTruthy();
    expect(screen.getByText('0 tahun')).toBeTruthy();
  });
  it('menampilkan tombol konversi utama untuk lamaran yang diterima', async () => {
    mock.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/hris/settings' ? {} : {
        ...detail,
        tahap: 'DITERIMA',
        aksi: 'JADIKAN_KARYAWAN',
      }),
    );
    tampil();
    expect(await screen.findByRole('button', { name: 'Jadikan karyawan' })).toBeTruthy();
    expect(screen.getByText(/Hasil:/)).toBeTruthy();
  });
  it('menyembunyikan pembatalan dan menerjemahkan status setelah konversi selesai', async () => {
    mock.get.mockImplementation((path: string) => Promise.resolve(
      path === '/hris/settings' ? {} : {
        ...detail,
        tahap: 'DITERIMA',
        konversi: { status: 'SELESAI', user_id: 'u-1', onboarding_id: 'on-1', dw_pekerja_id: null },
      },
    ));
    tampil();
    expect(await screen.findByText('Sudah bergabung')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Batalkan keputusan' })).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Lihat profil karyawan' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Lihat onboarding' })).toHaveLength(1);
  });
  it('tetap mengizinkan pembatalan saat konversi belum dilakukan', async () => {
    mock.get.mockImplementation((path: string) => Promise.resolve(
      path === '/hris/settings' ? {} : {
        ...detail,
        tahap: 'DITERIMA',
        konversi: { status: 'BELUM', user_id: null, onboarding_id: null, dw_pekerja_id: null },
      },
    ));
    tampil();
    expect(await screen.findByRole('button', { name: 'Batalkan keputusan' })).toBeTruthy();
  });
  it('menerjemahkan konversi yang perlu dilanjutkan', async () => {
    mock.get.mockImplementation((path: string) => Promise.resolve(
      path === '/hris/settings' ? {} : {
        ...detail,
        tahap: 'DITERIMA',
        konversi: { status: 'PERLU_DILANJUTKAN', user_id: null, onboarding_id: null, dw_pekerja_id: null },
      },
    ));
    tampil();
    expect(await screen.findByText('Belum selesai, perlu dilanjutkan')).toBeTruthy();
  });
  it('memindahkan fokus ke jadwal ketika aksi utama Lihat jadwal ditekan', async () => {
    const scrollIntoView = vi.fn();
    const prototype = HTMLElement.prototype as unknown as { scrollIntoView?: typeof scrollIntoView };
    const scrollSebelumnya = prototype.scrollIntoView;
    prototype.scrollIntoView = scrollIntoView;
    mock.get.mockImplementation((path: string) => Promise.resolve(
      path === '/hris/settings' ? {} : {
        ...detail,
        tahap: 'INTERVIEW',
        aksi: 'LIHAT_JADWAL',
        wawancara: [{ id: 'ww-1', jenis: 'WAWANCARA', mulai_at: Date.parse('2026-11-10T09:00:00+07:00'), lokasi: 'Kantor', status: 'TERJADWAL' }],
      },
    ));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Lihat jadwal' }));
    const jadwal = screen.getByRole('region', { name: 'Jadwal wawancara' });
    await waitFor(() => expect(jadwal).toHaveFocus());
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    prototype.scrollIntoView = scrollSebelumnya;
  });
  it('menampilkan seksi penawaran Pekerja Harian tanpa unduhan surat', async () => {
    const penawaran = {
      id: 'pn-1',
      posisi: 'Barista',
      nominal: 125000,
      satuan: 'HARI',
      tanggal_mulai: '2026-11-10',
      jawaban: 'MENUNGGU',
    };
    mock.get.mockImplementation((path: string) => Promise.resolve(
      path === '/hris/settings' ? {} : {
        ...detail,
        jenis_kerja: 'PEKERJA_HARIAN',
        penawaran: [penawaran],
      },
    ));
    tampil();
    expect(await screen.findByRole('region', { name: 'Penawaran' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unduh surat' })).toBeNull();
  });
  describe('lamaran dari website karir', () => {
    const website = {
      ...detail,
      sumber: 'WEBSITE',
      asal: 'wa',
      nomor_sama: true,
      nomor_bukti: 'LM-7K3Q9X',
      formulir: {
        pengalaman: 'Dua tahun di kedai kopi',
        kesiapan: 'Bisa mulai 1 Desember',
        email: 'nadia@example.test',
        kontak_baru: '081200000000',
      },
      persetujuan: [
        {
          jenis: 'REKRUTMEN',
          versi: 2,
          setuju: true,
          waktu: Date.parse('2026-11-06T09:00:00+07:00'),
        },
        {
          jenis: 'SIMPAN',
          versi: 2,
          setuju: false,
          waktu: Date.parse('2026-11-06T09:00:00+07:00'),
        },
      ],
    };
    const undangan = (daftar: unknown[] = []) => (path: string) =>
      Promise.resolve(
        path === '/hris/settings'
          ? {}
          : path.startsWith('/hris/karir/undangan')
            ? daftar
            : website,
      );

    it('menampilkan lencana, peringatan nomor sama, jawaban, persetujuan, dan nomor bukti', async () => {
      mock.get.mockImplementation(undangan());
      tampil();
      expect(await screen.findByText('Website · dari WhatsApp')).toBeTruthy();
      expect(screen.getByText(/Nomor HP sama dengan kandidat lain/)).toBeTruthy();
      expect(screen.getByText('Dua tahun di kedai kopi')).toBeTruthy();
      expect(screen.getByText('Bisa mulai 1 Desember')).toBeTruthy();
      expect(screen.getByText('081200000000')).toBeTruthy();
      expect(screen.getByText('LM-7K3Q9X')).toBeTruthy();
      expect(screen.getByText(/Proses rekrutmen: setuju/)).toBeTruthy();
      expect(screen.getByText(/Simpan untuk lowongan berikutnya: tidak setuju/)).toBeTruthy();
    });

    it('tidak menampilkan peringatan atau bagian website untuk lamaran biasa', async () => {
      mock.get.mockImplementation((path: string) =>
        Promise.resolve(
          path === '/hris/settings'
            ? {}
            : path.startsWith('/hris/karir/undangan')
              ? []
              : detail,
        ),
      );
      tampil();
      await screen.findByText('Nadia Putri');
      expect(screen.queryByText(/Nomor HP sama dengan kandidat lain/)).toBeNull();
      expect(screen.queryByText('DARI WEBSITE')).toBeNull();
    });

    it('membuat undangan lengkapi dan menampilkan link dengan Salin dan Kirim lewat WA', async () => {
      const tulis = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: tulis },
        configurable: true,
      });
      mock.get.mockImplementation(undangan());
      mock.post.mockResolvedValue({
        id: 'und-1',
        tujuan: 'LENGKAPI',
        lowongan_id: null,
        lowongan_posisi: null,
        lamaran_id: 'lam-1',
        status: 'MENUNGGU',
        dibuat_oleh: 'Dina',
        created_at: Date.parse('2026-11-21T10:00:00+07:00'),
        terpakai_at: null,
        dicabut_at: null,
        url: 'https://career.laksamanamuda.id/undangan/token-rahasia',
        wa_url: 'https://wa.me/628123456789?text=halo',
      });
      tampil();
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Minta lengkapi CV & persetujuan',
        }),
      );
      fireEvent.click(
        await screen.findByRole('button', { name: 'Buat link undangan' }),
      );
      await waitFor(() =>
        expect(mock.post).toHaveBeenCalledWith('/hris/karir/undangan', {
          tujuan: 'LENGKAPI',
          kandidat_id: 'kan-1',
          lamaran_id: 'lam-1',
        }),
      );
      expect(
        await screen.findByText(
          'https://career.laksamanamuda.id/undangan/token-rahasia',
        ),
      ).toBeTruthy();
      const wa = screen.getByRole('link', { name: 'Kirim lewat WA' });
      expect(wa.getAttribute('href')).toBe('https://wa.me/628123456789?text=halo');
      fireEvent.click(screen.getByRole('button', { name: 'Salin link' }));
      await waitFor(() =>
        expect(tulis).toHaveBeenCalledWith(
          'https://career.laksamanamuda.id/undangan/token-rahasia',
        ),
      );
    });

    it('mencabut undangan yang masih menunggu setelah konfirmasi', async () => {
      mock.get.mockImplementation(
        undangan([
          {
            id: 'und-9',
            tujuan: 'LENGKAPI',
            lowongan_id: null,
            lowongan_posisi: null,
            lamaran_id: 'lam-1',
            status: 'MENUNGGU',
            dibuat_oleh: 'Dina',
            created_at: Date.parse('2026-11-20T10:00:00+07:00'),
            terpakai_at: null,
            dicabut_at: null,
          },
        ]),
      );
      mock.post.mockResolvedValue({});
      tampil();
      fireEvent.click(await screen.findByRole('button', { name: 'Cabut' }));
      expect(mock.post).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Yakin cabut?' }));
      await waitFor(() =>
        expect(mock.post).toHaveBeenCalledWith('/hris/karir/undangan/und-9/cabut', {}),
      );
    });
  });
});
