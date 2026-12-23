import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { SlipGaji } from './SlipGaji';
import { PenyediaAuth } from '../lib/auth';
import { unduhTerlindungi } from '../lib/unduh';

vi.mock('../komponen/SaklarNominal', async () => import('../komponen/saklar-nominal-terbuka'));

vi.mock('../lib/unduh', () => ({
  unduhTerlindungi: vi.fn(),
}));

// Crew ESS slip: read-only own slip from the locked snapshot. Dummy salary only.
const BULAN = '2026-10';
const KRU = 'kru1';

const SLIP = {
  bulan: BULAN, user_id: KRU, nama: 'Kru Satu', bank_nama: 'BCA', bank_no: '123',
  pokok: 3000000, tunjangan_jabatan: 0, transport_makan: 0, tunjangan_kehadiran: 0, lembur: 0, thr: 0, rapel: 0,
  tunjangan_pajak: 0, klaim: 0, bruto_pajak: 3000000, upah_bpjs: 3000000, pph_ter: 0,
  bpjs_karyawan: { total: 120000 }, bpjs_perusahaan: { total: 300000 }, denda_telat: 0, denda_alpa: 0, thp: 2880000,
};

function tampil(awal: string, slip: unknown) {
  const f = vi.fn(async (url: string) => {
    if (String(url).includes('/hris/slip')) return new Response(JSON.stringify({ data: slip }), { status: 200 });
    return new Response(JSON.stringify({ data: { siapa: { id: KRU, nama: KRU }, lingkup: 'sendiri', bolehKelola: false, perhatian: [] } }), { status: 200 });
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[awal]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/slip" element={<SlipGaji bulanAwal={BULAN} />} />
            <Route path="/slip/:kruId" element={<SlipGaji bulanAwal={BULAN} />} />
            <Route path="/kelola/payroll/slip/:userId" element={<SlipGaji bulanAwal={BULAN} kelola />} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('hris_token', 'tes');
  localStorage.setItem('hris_nama', KRU);
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SlipGaji', () => {
  it('menampilkan slip beku dari server', async () => {
    tampil('/slip', SLIP);
    expect(await screen.findByText(/Rp2\.880\.000/)).toBeTruthy();
    expect(screen.getByText('Terkunci')).toBeTruthy();
  });

  it('tanpa pajak dan BPJS: baris potongan tidak ditampilkan', async () => {
    tampil('/slip', { ...SLIP, bpjs_karyawan: { total: 0 }, bpjs_perusahaan: { total: 0 }, thp: 3000000 });
    expect(await screen.findByText(/Total diterima/)).toBeTruthy();
    expect(screen.queryByText('PPh TER')).toBeNull();
    expect(screen.queryByText('Total potongan')).toBeNull();
    expect(screen.queryByText('Tunj. pajak (net)')).toBeNull();
  });

  it('menampilkan bonus dan potongan lain', async () => {
    tampil('/slip', { ...SLIP, tambahan: [{ nama: 'Bonus event', nominal: 500000 }], potongan_lain: [{ nama: 'Ganti seragam', nominal: 100000 }] });
    expect(await screen.findByText('Bonus event')).toBeTruthy();
    expect(screen.getByText('Ganti seragam')).toBeTruthy();
    expect(screen.getByText('Rp220.000')).toBeTruthy();
  });

  it('slip beku lama tetap menampilkan BPJS-nya', async () => {
    tampil('/slip', SLIP);
    expect(await screen.findByText('BPJS karyawan (kes + JHT + JP)')).toBeTruthy();
  });

  it('bulan tanpa slip menampilkan keadaan kosong dan tombol unduh tersembunyi', async () => {
    tampil('/slip', null);
    expect(await screen.findByText('Belum ada slip')).toBeTruthy();
    expect(screen.getByText('Belum terkunci')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Unduh PDF/i })).toBeNull();
  });

  it('slip orang lain ditolak tanpa bertanya ke server', async () => {
    const f = tampil('/slip/orang-lain', SLIP);
    expect(await screen.findByText(/Akses ditolak/)).toBeTruthy();
    expect(f.mock.calls.some(([u]) => String(u).includes('/hris/slip'))).toBe(false);
  });

  it('HR membuka slip kru lewat layar kelola dengan judul nama kru', async () => {
    const f = tampil('/kelola/payroll/slip/kru2?bulan=2026-10', SLIP);
    expect(await screen.findByRole('heading', { name: 'Slip gaji · Kru Satu' })).toBeTruthy();
    expect(screen.queryByText(/Akses ditolak/)).toBeNull();
    expect(f.mock.calls.some(([u]) => String(u).includes('user_id=kru2'))).toBe(true);
  });

  it('mengunduh PDF dengan path benar pada mode ESS', async () => {
    (unduhTerlindungi as Mock).mockResolvedValue(undefined);
    tampil('/slip', SLIP);
    const tombol = await screen.findAllByRole('button', { name: /Unduh PDF/i });
    expect(tombol.length).toBe(2);
    expect(tombol[0]).toBeDefined();
    fireEvent.click(tombol[0]!);
    expect(unduhTerlindungi).toHaveBeenCalledWith(
      `/hris/slip/pdf?bulan=${BULAN}`,
      `slip-gaji-${BULAN}.pdf`,
    );
  });

  it('mengunduh PDF dengan user_id pada mode Kelola', async () => {
    (unduhTerlindungi as Mock).mockResolvedValue(undefined);
    tampil('/kelola/payroll/slip/kru2?bulan=2026-10', SLIP);
    const tombol = await screen.findAllByRole('button', { name: /Unduh PDF/i });
    expect(tombol[0]).toBeDefined();
    fireEvent.click(tombol[0]!);
    expect(unduhTerlindungi).toHaveBeenCalledWith(
      `/hris/slip/pdf?bulan=${BULAN}&user_id=kru2`,
      `slip-gaji-${BULAN}.pdf`,
    );
  });

  it('menangani keadaan sibuk dan mencegah klik ganda saat mengunduh', async () => {
    let selesai!: (v?: void) => void;
    (unduhTerlindungi as Mock).mockImplementation(() => new Promise<void>((resolve) => { selesai = resolve; }));
    tampil('/slip', SLIP);
    const tombol = await screen.findAllByRole('button', { name: /Unduh PDF/i });
    expect(tombol[0]).toBeDefined();
    fireEvent.click(tombol[0]!);

    // Sedang sibuk mengunduh
    expect(screen.getAllByRole('button', { name: /Mengunduh/i })[0]).toBeDisabled();
    // Klik ganda dicegah
    fireEvent.click(tombol[0]!);
    expect(unduhTerlindungi).toHaveBeenCalledTimes(1);

    selesai();
    await waitFor(() => {
      expect(screen.queryByText(/Mengunduh/i)).toBeNull();
    });
  });

  it('menampilkan pesan gagal dengan role alert bila unduhan gagal', async () => {
    (unduhTerlindungi as Mock).mockRejectedValue(new Error('Koneksi terputus.'));
    tampil('/slip', SLIP);
    const tombol = await screen.findAllByRole('button', { name: /Unduh PDF/i });
    expect(tombol[0]).toBeDefined();
    fireEvent.click(tombol[0]!);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Koneksi terputus.');
  });

  it('kartu rincian memakai komponen dengan nama asli dan uang makan tersendiri bila ada', async () => {
    tampil('/slip', {
      ...SLIP,
      komponen: [
        { kode: 'kesehatan', nama: 'TJ Kesehatan', nilai: 250000 },
        { kode: 'project', nama: 'TJ Project', nilai: 150000 },
        { kode: 'makan', nama: 'Uang makan', nilai: 400000 },
      ],
      hari_makan: 20,
    });
    expect(await screen.findByText('TJ Kesehatan')).toBeTruthy();
    expect(screen.getByText('Rp250.000')).toBeTruthy();
    expect(screen.getByText('TJ Project')).toBeTruthy();
    expect(screen.getByText('Rp150.000')).toBeTruthy();
    expect(screen.getByText('Uang makan')).toBeTruthy();
    expect(screen.getByText('Rp400.000')).toBeTruthy();
    expect(screen.getByText('Uang makan 20 hari hadir')).toBeTruthy();
    // Kartu lama tidak muncul
    expect(screen.queryByText('Tunj. jabatan')).toBeNull();
    expect(screen.queryByText('Transport + makan')).toBeNull();
    expect(screen.queryByText('Tunj. kehadiran')).toBeNull();
  });

  it('slip lama tanpa komponen tetap menampilkan rincian lama', async () => {
    tampil('/slip', {
      ...SLIP,
      tunjangan_jabatan: 500000,
      transport_makan: 300000,
      tunjangan_kehadiran: 150000,
      hari_makan: 15,
    });
    expect(await screen.findByText('Tunj. jabatan')).toBeTruthy();
    expect(screen.getByText('Rp500.000')).toBeTruthy();
    expect(screen.getByText('Transport + makan')).toBeTruthy();
    expect(screen.getByText('Rp300.000')).toBeTruthy();
    expect(screen.getByText('Uang makan 15 hari hadir')).toBeTruthy();
    expect(screen.getByText('Tunj. kehadiran')).toBeTruthy();
    expect(screen.getByText('Rp150.000')).toBeTruthy();
  });
  it('slip dari dua paket gaji menampilkan keterangan tanggal berubah dan kotor dikurangi potongan sama dengan THP', async () => {
    tampil('/slip', {
      ...SLIP,
      pokok: 2880000,
      komponen: [{ kode: 'kesehatan', nama: 'TJ Kesehatan', nilai: 360000 }],
      pergantian_gaji: { tanggal: '2026-10-22' },
      bpjs_karyawan: { total: 120000 },
      thp: 3120000,
    });
    expect(await screen.findByText('Gaji berubah mulai 22 Oktober 2026')).toBeTruthy();
    expect(screen.getByText('TJ Kesehatan')).toBeTruthy();
    expect(screen.getByText('Rp360.000')).toBeTruthy();
    expect(screen.getByText(/Kotor Rp3\.240\.000 - potongan Rp120\.000/)).toBeTruthy();
  });

  it('slip satu paket tidak menampilkan keterangan pergantian', async () => {
    tampil('/slip', SLIP);
    await screen.findByText(/Total diterima/);
    expect(screen.queryByText(/Gaji berubah mulai/)).toBeNull();
  });
});
