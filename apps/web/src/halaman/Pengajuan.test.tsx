import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Ref } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Pengajuan } from './Pengajuan';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';
import { galat } from '../lib/test-galat';

vi.mock('../lib/absen-manual', async (impor) => ({ ...(await impor<object>()), fotoKeBase64: vi.fn(async () => 'QUJD') }));
vi.mock('../lib/api', async (impor) => {
  const asli = await impor<typeof import('../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), del: vi.fn() },
    sesiMati: () => false,
  };
});

vi.mock('../lib/wajah/Kamera', () => ({
  Kamera: ({ videoRef }: { videoRef: Ref<HTMLVideoElement> }) => <video ref={videoRef} />,
  jepret: async () => ({ blob: new Blob(['proof']) }),
}));

const daftarIzin = [
  {
    id: 'p1', user_id: 'u-1', nama: 'Kru Uji', jenis: 'IZIN', tgl_mulai: '2026-10-28', tgl_selesai: '2026-10-28',
    hari: 1, alasan: 'Sakit', ada_lampiran: false, lampiran_nama: null, lampiran_url: null, status: 'MENUNGGU',
    head_oleh: '', head_nota: '', hrd_oleh: '', hrd_nota: '', berubah: 1,
  },
];

const shiftMaster = [
  {
    kode: 'PAGI', nama: 'Pagi', warna: '#fff', mulai: '08:00', selesai: '17:00',
    blok: [{ mulai: '08:00', selesai: '17:00' }], libur: false, divisi: [], aktif: true, urutan: 1, terkunci: false,
  },
  {
    kode: 'MALAM', nama: 'Malam', warna: '#000', mulai: '20:00', selesai: '05:00',
    blok: [{ mulai: '20:00', selesai: '05:00' }], libur: false, divisi: [], aktif: true, urutan: 2, terkunci: false,
  },
];

function tampil(path = '/pengajuan') {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes><Route path="/pengajuan/*" element={<Pengajuan />} /><Route path="/" element={<p>Beranda utama</p>} /></Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function pilihTanggalKalender(hari: number) {
  const kalender = within(screen.getByRole('region', { name: 'Kalender tanggal pengajuan' }));
  const tombol = kalender.getAllByRole('button', { name: new RegExp(`${hari} oktober 2026`, 'i') })
    .find((opsi) => !opsi.hasAttribute('disabled'));
  fireEvent.click(tombol!);
}

const SALDO_8 = { PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } };

// Server preview answer for a range; `ganti` overrides single fields.
const pratinjauHari = (ganti: Record<string, unknown> = {}) => ({
  hari: 3, hari_saldo: 3, tanggal_libur: [], saldo: 8, cukup: true, ...ganti,
});

function mockSaldoDanPratinjau(pratinjau: () => Promise<unknown>, saldo: unknown = SALDO_8) {
  (klien.get as Mock).mockImplementation((url: string) => {
    const u = String(url);
    if (u.startsWith('/hris/requests/preview')) return pratinjau();
    if (u.startsWith('/hris/balances')) return Promise.resolve(saldo);
    if (u.startsWith('/hris/calendar') || u.startsWith('/hris/me/jadwal')) return Promise.resolve([]);
    return Promise.resolve([]);
  });
}

const JENIS_IZIN = [
  { id: 'j-sakit', nama: 'Sakit', dibayar: true, wajib_bukti: true, aktif: true, urutan: 1, berubah: 1 },
  { id: 'j-lain', nama: 'Lainnya', dibayar: false, wajib_bukti: false, aktif: true, urutan: 2, berubah: 1 },
];

function besokIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function jadwalUbah() {
  return [
    { tanggal: besokIso(), kode: 'PAGI', nama: 'Pagi', warna: '#fca5a5', mulai: '08:00', selesai: '17:00', blok: [], libur: false },
    { tanggal: '2099-01-01', kode: 'OFF', nama: 'Off', warna: '', mulai: '', selesai: '', blok: [], libur: true },
  ];
}

async function lampirkanFoto() {
  fireEvent.change(screen.getByLabelText('Foto bukti absen'), { target: { files: [new File(['x'], 'bukti.jpg', { type: 'image/jpeg' })] } });
  await screen.findByAltText('Foto bukti yang dipilih');
}

describe('Pengajuan empat jenis', () => {
  beforeEach(() => {
    // The calendar opens on the current month; the fixtures are October 2026.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T10:00:00+07:00') });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('grid jenis memisahkan form cuti dan izin', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      return Promise.resolve(daftarIzin);
    });
    tampil();

    for (const label of ['Izin tidak masuk', 'Cuti', 'Libur pengganti', 'Ubah shift', 'Koreksi absen']) {
      expect(await screen.findByRole('link', { name: label })).toBeTruthy();
    }
    expect(await screen.findByRole('heading', { name: 'Pengajuan terakhir' })).toBeTruthy();
    expect(await screen.findByText(/Sakit/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /foto bukti/i })).toBeNull();

    expect(screen.getByRole('link', { name: 'Cuti' })).toHaveAttribute('href', '/pengajuan/cuti');
    expect(screen.getByRole('link', { name: 'Izin tidak masuk' })).toHaveAttribute('href', '/pengajuan/izin');
  });

  it('ubin cuti terkunci saat saldo 0 dan masih probation, tetapi tetap membuka form', async () => {
    (klien.get as Mock).mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances/me')) return Promise.resolve({
        PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 0 },
      });
      if (String(url).startsWith('/hris/me/profile')) return Promise.resolve({ status_kerja: 'probation', divisi: { id: 'd1', kode: 'bar', nama: 'Bar' } });
      return Promise.resolve([]);
    });
    tampil();
    const cuti = await screen.findByRole('link', { name: 'Cuti' });
    await waitFor(() => expect(cuti).toHaveAccessibleDescription('Bertambah setelah lulus probation'));
    expect(cuti).toHaveAttribute('href', '/pengajuan/cuti');
    expect(screen.getByRole('link', { name: 'Libur pengganti' })).not.toHaveAttribute('aria-describedby');
  });

  it('ubin cuti tidak terkunci untuk karyawan tetap meski saldo 0', async () => {
    (klien.get as Mock).mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances/me')) return Promise.resolve({
        PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 0 },
      });
      if (String(url).startsWith('/hris/me/profile')) return Promise.resolve({ status_kerja: 'tetap', divisi: { id: 'd1', kode: 'bar', nama: 'Bar' } });
      return Promise.resolve([]);
    });
    tampil();
    expect(await screen.findByText('0 hari')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Cuti' })).not.toHaveAttribute('aria-describedby');
    expect(screen.getByText('Saldo cuti')).toBeTruthy();
  });

  it('kartu cuti membuka layar langkah pertama tanpa kartu beranda', async () => {
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    expect(await screen.findByRole('region', { name: 'Alur pengajuan' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tanggal' })).toHaveAttribute('aria-current', 'step');
    expect(screen.queryByRole('heading', { name: 'Tidak masuk kerja' })).toBeNull();
  });

  it('panah kembali dari langkah pertama menuju beranda pengajuan', async () => {
    tampil('/pengajuan/cuti');
    fireEvent.click(await screen.findByRole('button', { name: 'Kembali' }));
    expect(await screen.findByRole('heading', { name: 'Mau mengajukan apa?' })).toBeTruthy();
  });

  it('langkah 2 di URL kembali ke langkah 1 bila tanggal belum valid', async () => {
    tampil('/pengajuan/cuti?langkah=2');
    expect(await screen.findByRole('region', { name: 'Alur pengajuan' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tanggal' })).toHaveAttribute('aria-current', 'step'));
  });

  it('route pengajuan yang tidak dikenal kembali ke beranda pengajuan', async () => {
    tampil('/pengajuan/xyz');
    expect(await screen.findByRole('heading', { name: 'Mau mengajukan apa?' })).toBeTruthy();
  });

  it('form ubah shift memilih dari daftar jadwal sendiri dan mengirim sekali setelah tinjau', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      if (String(url).startsWith('/hris/me/profile')) return Promise.resolve({ divisi: { id: 'd1', kode: 'bar', nama: 'Bar' } });
      if (String(url).startsWith('/hris/me/jadwal')) return Promise.resolve(jadwalUbah());
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();

    fireEvent.click(await screen.findByRole('link', { name: 'Ubah shift' }));
    const daftar = await screen.findByRole('list', { name: 'Jadwal kerjamu' });
    // OFF days are not offered; only the working shift is.
    const pilihan = within(daftar).getAllByRole('button');
    expect(pilihan).toHaveLength(1);
    expect(pilihan[0]!.textContent).toContain('Besok');
    expect(pilihan[0]!.textContent).toContain('08:00–17:00');
    fireEvent.click(pilihan[0]!);
    expect(pilihan[0]!.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByText(/Sekarang Pagi, 08:00–17:00/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Malam · MALAM/i }));
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    const tinjauShift = await screen.findByRole('region', { name: 'Tinjau pengajuan' });
    expect(tinjauShift.textContent).toContain('Pagi (PAGI) · 08:00–17:00');
    expect(tinjauShift.textContent).toContain('Malam (MALAM) · 20:00–05:00 +1 hari');
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/tim/ubah-shift');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ tanggal_kerja: besokIso(), shift_baru: 'MALAM', alasan: 'Acara keluarga' });
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
    expect(await screen.findByText(/pengajuan terkirim/i)).toBeTruthy();
  });

  it('form ubah shift tanpa shift kerja menampilkan keadaan kosong dan bisa memuat 2 minggu berikutnya', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      return Promise.resolve([]);
    });
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Ubah shift' }));
    expect(await screen.findByText(/belum ada shift kerja dalam 14 hari ke depan/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan 2 minggu berikutnya' }));
    expect(await screen.findByText(/belum ada shift kerja dalam 28 hari ke depan/i)).toBeTruthy();
    expect(ambil.mock.calls.some(([u]) => String(u).startsWith('/hris/me/jadwal') && String(u).includes('sampai='))).toBe(true);
  });

  it('cuti menghitung tiga hari kerja dan saldo tersisa sebelum mengirim', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/requests/preview')) return Promise.resolve(pratinjauHari());
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      if (String(url).startsWith('/hris/calendar') || String(url).startsWith('/hris/me/jadwal')) return Promise.resolve([]);
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    pilihTanggalKalender(30);
    expect(await screen.findByText('3 hari dipotong dari saldo cuti')).toBeTruthy();
    expect(screen.getByText('Sisa jadi 5 hari')).toBeTruthy();
    expect(klien.get).toHaveBeenCalledWith('/hris/requests/preview?jenis=CUTI&dari=2026-10-28&sampai=2026-10-30');
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByRole('region', { name: 'Tinjau pengajuan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledWith('/hris/requests', expect.objectContaining({
      jenis: 'CUTI', dari: '2026-10-28', sampai: '2026-10-30',
    })));
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
  });

  it('kalender memilih rentang tiga hari kerja dan memperbarui ringkasan saldo', async () => {
    mockSaldoDanPratinjau(() => Promise.resolve(pratinjauHari()));
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    pilihTanggalKalender(30);
    expect(await screen.findByText('3 hari dipotong dari saldo cuti')).toBeTruthy();
    expect(screen.getByText('Sisa jadi 5 hari')).toBeTruthy();
  });

  it('hari yang tidak dipotong dari server dicantumkan dan sisa memakai hari_saldo', async () => {
    mockSaldoDanPratinjau(() => Promise.resolve(pratinjauHari({ hari: 3, hari_saldo: 2, tanggal_libur: ['2026-10-29'] })));
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    pilihTanggalKalender(30);
    expect(await screen.findByText('2 hari dipotong dari saldo cuti')).toBeTruthy();
    expect(screen.getByText(/Tidak dipotong \(hari libur\): 29 Okt/)).toBeTruthy();
    expect(screen.getByText('Sisa jadi 6 hari')).toBeTruthy();
  });

  it('semua tanggal sudah libur: dijelaskan dan tidak ada saldo terpakai', async () => {
    mockSaldoDanPratinjau(() => Promise.resolve(pratinjauHari({ hari: 2, hari_saldo: 0, tanggal_libur: ['2026-10-24', '2026-10-25'] })));
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Libur pengganti' }));
    pilihTanggalKalender(24);
    pilihTanggalKalender(25);
    expect(await screen.findByText(/sudah hari libur, jadi tidak ada saldo yang terpakai/)).toBeTruthy();
    expect(screen.getByText('0 hari dipotong dari saldo PH')).toBeTruthy();
  });

  it('saldo tidak cukup menampilkan kekurangan, menahan lanjut dan kirim', async () => {
    mockSaldoDanPratinjau(() => Promise.resolve(pratinjauHari({ hari_saldo: 3, saldo: 1, cukup: false })));
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    pilihTanggalKalender(30);
    expect(await screen.findByText(/Saldo cuti kurang 2 hari/)).toBeTruthy();
    expect(screen.queryByText(/Sisa jadi/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Saldo cuti kurang 2 hari/);
    expect(screen.queryByLabelText(/^alasan/i)).toBeNull();
    expect(klien.post).not.toHaveBeenCalled();
  });

  it('pratinjau gagal: estimasi diberi tahu tidak tersedia dan pengajuan tetap bisa dikirim', async () => {
    mockSaldoDanPratinjau(() => Promise.reject(galat('server_error', 'Gagal', 500)));
    (klien.post as Mock).mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    expect(await screen.findByText(/Perkiraan hari belum tersedia/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.change(await screen.findByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByText('Perkiraan tidak tersedia')).toBeTruthy();
    const kirimTombol = screen.getByRole('button', { name: /kirim pengajuan/i });
    expect(kirimTombol).toBeEnabled();
    fireEvent.click(kirimTombol);
    await waitFor(() => expect(klien.post).toHaveBeenCalled());
  });

  it('jawaban pratinjau lama tidak menimpa pilihan tanggal yang baru', async () => {
    let selesaiLama: (nilai: unknown) => void = () => {};
    let panggilan = 0;
    mockSaldoDanPratinjau(() => {
      panggilan += 1;
      if (panggilan === 1) return new Promise((selesai) => { selesaiLama = selesai; });
      return Promise.resolve(pratinjauHari({ hari: 1, hari_saldo: 1, saldo: 8 }));
    });
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    await waitFor(() => expect(panggilan).toBe(1));
    pilihTanggalKalender(30);
    expect(await screen.findByText('1 hari dipotong dari saldo cuti')).toBeTruthy();
    selesaiLama(pratinjauHari({ hari_saldo: 9, saldo: 8, cukup: false }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('1 hari dipotong dari saldo cuti')).toBeTruthy();
    expect(screen.queryByText(/kurang/)).toBeNull();
  });

  it('filter Menunggu hanya menampilkan item menunggu dan catatan penolakan tampil', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift') || String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      return Promise.resolve([
        { ...daftarIzin[0], id: 'waiting', status: 'MENUNGGU', alasan: 'Sakit' },
        { ...daftarIzin[0], id: 'rejected', status: 'DITOLAK', alasan: 'Acara', head_nota: 'Jadwal tim sudah penuh.' },
      ]);
    });
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Lihat semua' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menunggu' }));
    expect(await screen.findByText('1 hari · Sakit')).toBeTruthy();
    expect(screen.queryByText('1 hari · Acara')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Semua' }));
    expect(await screen.findByText('Jadwal tim sudah penuh.')).toBeTruthy();
    expect(screen.getByText('Catatan')).toBeTruthy();
  });

  it('izin mengirim payload foto dan alasan yang sama setelah langkah tinjau', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (url.includes('/hris/izin-jenis')) return Promise.resolve(JENIS_IZIN);
      if (String(url).startsWith('/hris/balances')) {
        return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      }
      return Promise.resolve([]);
    });
    kirim.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Izin tidak masuk' }));
    pilihTanggalKalender(28);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sakit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ambil foto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Jepret bukti' }));
    await screen.findByText(/Bukti terpasang/);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pengajuan' }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim).toHaveBeenCalledWith('/hris/requests', expect.objectContaining({
      jenis: 'IZIN',
      izin_jenis_id: 'j-sakit',
      dari: '2026-10-28',
      alasan: 'Sakit',
      lampiran: 'cHJvb2Y=',
      lampiran_nama: 'bukti-2026-10-28.jpg',
    }));
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
  });

  it('jenis izin menentukan bukti dan memberi tahu dibayar atau tidak', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (url.includes('/hris/izin-jenis')) return Promise.resolve(JENIS_IZIN);
      if (url.includes('/hris/balances') || url.includes('saldo')) {
        return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      }
      return Promise.resolve([]);
    });
    kirim.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Izin tidak masuk' }));
    pilihTanggalKalender(28);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lainnya' }));
    expect(screen.getByText(/tidak dibayar/)).toBeTruthy();
    expect(screen.getByText('Bukti foto (opsional)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pengajuan' }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ izin_jenis_id: 'j-lain', alasan: 'Lainnya' });
    expect(kirim.mock.calls[0]?.[1]).not.toHaveProperty('lampiran');
  });

  it('kembali ke tanggal mempertahankan alasan dan tinjau menampilkan pemutus profil', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/requests/preview')) return Promise.resolve(pratinjauHari({ hari: 1, hari_saldo: 1 }));
      if (String(url).startsWith('/hris/me/profile')) return Promise.resolve({
        pemutus: { divisi: { id: 'd1', nama: 'Bar' }, kepala: [{ user_id: 'u1', nama: 'Rina' }], hr_pengganti: false },
      });
      if (String(url).startsWith('/hris/calendar') || String(url).startsWith('/hris/me/jadwal')) return Promise.resolve([]);
      return Promise.resolve([]);
    });
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect((await screen.findByLabelText(/^alasan/i) as HTMLTextAreaElement).value).toBe('Acara keluarga');
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByText('Diajukan ke Rina · Kepala Bar')).toBeTruthy();
  });

  it('lembar terkirim membuka pengajuan saya', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      return Promise.resolve([]);
    });
    kirim.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pengajuan' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Lihat pengajuan saya' }));
    expect(await screen.findByRole('heading', { name: 'Pengajuan saya' })).toBeTruthy();
  });

  it('setelah kirim kembali ke daftar pengajuan dengan lembar terkirim', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      return Promise.resolve([]);
    });
    kirim.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('link', { name: 'Cuti' }));
    pilihTanggalKalender(28);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pengajuan' }));
    expect(await screen.findByRole('heading', { name: 'Pengajuan terkirim' })).toBeTruthy();
    // The sheet sits over the hub (inert while the modal is open).
    expect(screen.getByRole('heading', { name: 'Mau mengajukan apa?', hidden: true })).toBeTruthy();
    expect(screen.getByText(/Cuti · .*Acara keluarga/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Selesai' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Pengajuan terkirim' })).toBeNull());
    expect(screen.getByRole('heading', { name: 'Mau mengajukan apa?' })).toBeTruthy();
  });

  it('riwayat bisa disaring jenis dan status', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/ubah-shift')) {
        return Promise.resolve([{
          id: 'u1', user_id: 'u-1', nama: 'Kru Uji', tanggal_kerja: '2026-10-27',
          status: 'APPLYING', alasan: 'x',
          diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: 'Head', diputus_at: 2,
          catatan: null, berubah: 2,
          shift_lama: { kode: 'PAGI', nama: 'Pagi', mulai: '08:00', selesai: '17:00', blok: [], libur: false, m: '', s: '', n: '' },
          shift_baru: { kode: 'MALAM', nama: 'Malam', mulai: '20:00', selesai: '05:00', blok: [], libur: false, m: '', s: '', n: '' },
          terkini: null, konflik: false,
        }]);
      }
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve([]);
      return Promise.resolve(daftarIzin);
    });
    tampil();
    await screen.findByText(/sakit/i);

    fireEvent.click(screen.getByRole('button', { name: 'Lihat semua' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Jenis' }), { target: { value: 'UBAH_SHIFT' } });
    expect(await screen.findByRole('heading', { name: 'Ubah shift' })).toBeTruthy();
    expect(screen.getAllByText('Sedang diterapkan').length).toBeGreaterThan(0);
    const barisShift = screen.getByRole('heading', { name: 'Ubah shift' }).closest('li');
    expect(barisShift).not.toBeNull();
    expect(within(barisShift as HTMLElement).getByText('PAGI → MALAM')).toBeTruthy();
    expect(within(barisShift as HTMLElement).queryByRole('button', { name: 'Batalkan' })).toBeNull();
    expect(screen.queryByText(/sakit/i)).toBeNull();

    fireEvent.change(screen.getByRole('combobox', { name: 'Jenis' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Menunggu' }));
    expect(await screen.findByText(/sakit/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Ubah shift' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Semua' }));
    expect(screen.getByRole('heading', { name: 'Ubah shift' })).toBeTruthy();
  });

  it('form koreksi absen mengirim tanggal, arah, jam sekali setelah tinjau', async () => {
    vi.setSystemTime(new Date('2026-10-26T10:00:00+07:00'));
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();

    fireEvent.click(await screen.findByRole('link', { name: 'Koreksi absen' }));
    expect(await screen.findByText(/maksimal 7 hari ke belakang/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/tanggal kerja/i), { target: { value: '2026-10-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pulang' }));
    fireEvent.change(screen.getByLabelText(/jam yang benar/i), { target: { value: '18:05' } });
    fireEvent.change(screen.getByLabelText(/alasan koreksi/i), { target: { value: 'Lupa clock-out' } });
    await lampirkanFoto();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/tim/koreksi-absen');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({
      tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', alasan: 'Lupa clock-out',
    });
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
    expect(await screen.findByRole('heading', { name: /pengajuan terkirim/i })).toBeTruthy();
  });

  it('koreksi di hari shift split mengirim nomor blok', async () => {
    vi.setSystemTime(new Date('2026-10-26T10:00:00+07:00'));
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ aturan: { koreksiMaksHari: 7 } });
      if (String(url).startsWith('/hris/me/jadwal')) return Promise.resolve([{
        tanggal: '2026-10-25', kode: 'SPLIT', nama: 'Split', warna: '', mulai: '11:00', selesai: '23:00',
        blok: [{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }], libur: false,
      }]);
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();

    fireEvent.click(await screen.findByRole('link', { name: 'Koreksi absen' }));
    fireEvent.change(screen.getByLabelText(/tanggal kerja/i), { target: { value: '2026-10-25' } });
    expect(await screen.findByRole('region', { name: 'Ringkasan absensi' })).toBeTruthy();
    expect(await screen.findByText('Blok 2 · 18:00–23:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(await screen.findByRole('button', { name: /Blok 2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Pulang' }));
    fireEvent.change(screen.getByLabelText(/jam yang benar/i), { target: { value: '23:05' } });
    fireEvent.change(screen.getByLabelText(/alasan koreksi/i), { target: { value: 'Lupa absen pulang' } });
    await lampirkanFoto();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledWith('/hris/tim/koreksi-absen', expect.objectContaining({ blok: 2 })));
  });

  it('koreksi terisi dari query lupa pulang langsung ke langkah jam dan alasan', async () => {
    vi.setSystemTime(new Date('2026-11-15T10:00:00+07:00'));
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ aturan: { koreksiMaksHari: 7 } });
      if (String(url).startsWith('/hris/me/jadwal')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/punches')) return Promise.resolve({ ketukan: [] });
      return Promise.resolve([]);
    });
    kirim.mockResolvedValue({});
    tampil('/pengajuan/koreksi?tanggal=2026-11-14&arah=PULANG&blok=1');

    expect(await screen.findByLabelText(/jam yang benar/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pulang' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText(/jam yang benar/i), { target: { value: '23:30' } });
    fireEvent.change(screen.getByLabelText(/alasan koreksi/i), { target: { value: 'Lupa clock-out' } });
    await lampirkanFoto();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    await waitFor(() => expect(kirim).toHaveBeenCalledWith('/hris/tim/koreksi-absen', expect.objectContaining({
      tanggal_kerja: '2026-11-14', arah: 'PULANG', jam: '23:30',
    })));
  });

  it('koreksi mengabaikan query di luar rentang tanggal', async () => {
    vi.setSystemTime(new Date('2026-11-15T10:00:00+07:00'));
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ aturan: { koreksiMaksHari: 7 } });
      return Promise.resolve([]);
    });
    tampil('/pengajuan/koreksi?tanggal=2026-10-01&arah=PULANG');
    expect(await screen.findByText(/maksimal 7 hari ke belakang/i)).toBeTruthy();
    expect(screen.queryByLabelText(/jam yang benar/i)).toBeNull();
  });

  it('riwayat koreksi tampil dan bisa dibatalkan saat menunggu', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/koreksi-absen')) {
        return Promise.resolve([{
          id: 'k1', user_id: 'u-1', nama: 'Kru Uji', divisi: null, tanggal_kerja: '2026-10-25',
          arah: 'PULANG', jam: '18:05', blok: 2, status: 'MENUNGGU', alasan: 'Lupa',
          diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null,
          catatan: null, berubah: 3,
        }]);
      }
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve([]);
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Lihat semua' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Jenis' }), { target: { value: 'KOREKSI_ABSEN' } });
    expect(await screen.findByRole('heading', { name: 'Koreksi absen' })).toBeTruthy();

    const baris = screen.getByRole('heading', { name: 'Koreksi absen' }).closest('li');
    expect(baris).not.toBeNull();
    expect(within(baris as HTMLElement).getByText('Pulang 18:05 · Blok 2')).toBeTruthy();
    fireEvent.click(within(baris as HTMLElement).getByRole('button', { name: 'Batalkan' }));
    // Confirm inside LembarBawah instead of the browser dialog.
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Batalkan' }));
    await waitFor(() => expect(kirim).toHaveBeenCalledWith('/hris/tim/koreksi-absen/k1/batal', { berubah: 3 }));
  });

  it('gagal batal berkode menampilkan pesan Indonesia', async () => {
    const ambil = klien.get as Mock;
    const hapus = klien.del as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift') || String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      return Promise.resolve(daftarIzin);
    });
    hapus.mockRejectedValueOnce(galat('sudah_final', 'Sudah final.'));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Lihat semua' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Batalkan' }));
    // Confirm inside LembarBawah instead of the browser dialog.
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Batalkan' }));
    expect(await screen.findByText(/pengajuan ini sudah final/i)).toBeTruthy();
  });

  it('jenis izin Sakit menampilkan catatan bukti rahasia, langsung HR, dan batas tanggal lewat', async () => {
    const aturanIzin = [
      {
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
      },
      {
        id: 'j-kamera',
        nama: 'Dinas luar',
        dibayar: true,
        batas_dibayar_hari: null,
        tanpa_kepala: false,
        bukti_rahasia: false,
        bukti_galeri: false,
        mundur_koreksi: false,
        wajib_bukti: true,
        aktif: true,
        urutan: 2,
        berubah: 1,
      },
    ];
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (url.includes('/hris/izin-jenis')) return Promise.resolve(aturanIzin);
      if (String(url).startsWith('/hris/me/today')) return Promise.resolve({ aturan: { koreksiMaksHari: 7 } });
      if (String(url).startsWith('/hris/me/profile')) return Promise.resolve({
        pemutus: { divisi: { id: 'd1', nama: 'Bar' }, kepala: [{ user_id: 'u1', nama: 'Rina' }], hr_pengganti: false },
      });
      if (String(url).startsWith('/hris/balances')) {
        return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      }
      return Promise.resolve([]);
    });

    tampil('/pengajuan/izin');
    // Pick a past date within koreksiMaksHari (today is 2026-10-20; 18 Okt is 2 days ago).
    pilihTanggalKalender(18);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));

    // Every kind keeps the gallery picker; only the secret-proof note depends on the kind
    fireEvent.click(await screen.findByRole('button', { name: 'Dinas luar' }));
    expect(screen.getByRole('button', { name: 'Pilih dari galeri' })).toBeTruthy();
    expect(screen.queryByText('Bukti hanya dilihat HR.')).toBeNull();

    // Switch to Sakit: secret proof note, pay cap note
    fireEvent.click(screen.getByRole('button', { name: 'Sakit' }));
    expect(screen.getByText('Izin ini dibayar sampai 3 hari per bulan.')).toBeTruthy();
    expect(screen.getByText('Bukti hanya dilihat HR.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pilih dari galeri' })).toBeTruthy();

    // Going back to Step 1 enforces min = today - koreksiMaksHari (Oct 13 enabled, Oct 12 disabled)
    fireEvent.click(screen.getByRole('button', { name: 'Tanggal' }));
    expect(await screen.findByText('Tanggal lewat maksimal 7 hari ke belakang.')).toBeTruthy();
    const kalender = within(screen.getByRole('region', { name: 'Kalender tanggal pengajuan' }));
    expect(kalender.getByRole('button', { name: /12 oktober 2026/i })).toBeDisabled();
    expect(kalender.getByRole('button', { name: /13 oktober 2026/i })).toBeEnabled();

    // Forward to Step 2, attach proof, and check Step 3 direct-to-HR note
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ambil foto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Jepret bukti' }));
    await screen.findByText(/Bukti terpasang/);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(await screen.findByText('Pengajuan ini langsung diputus HR.')).toBeTruthy();
    expect(screen.getByText('Diputus oleh HR')).toBeTruthy();
  });

  it('galat 422 terlalu_lama saat kirim izin mundur menampilkan pesan server secara jelas', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (url.includes('/hris/izin-jenis')) {
        return Promise.resolve([
          {
            id: 'j-sakit',
            nama: 'Sakit',
            dibayar: true,
            batas_dibayar_hari: null,
            tanpa_kepala: false,
            bukti_rahasia: false,
            bukti_galeri: true,
            mundur_koreksi: true,
            wajib_bukti: false,
            aktif: true,
            urutan: 1,
            berubah: 1,
          },
        ]);
      }
      if (String(url).startsWith('/hris/balances')) {
        return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      }
      return Promise.resolve([]);
    });
    kirim.mockRejectedValueOnce(
      galat('terlalu_lama', 'Pengajuan izin maksimal 7 hari ke belakang. Hubungi HR untuk tanggal yang lebih lama.', 422),
    );

    tampil('/pengajuan/izin');
    pilihTanggalKalender(5);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sakit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pengajuan' }));
    expect(await screen.findByText(/Pengajuan izin maksimal 7 hari ke belakang/)).toBeTruthy();
  });
});
