import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { barisSusun, PayrollRun } from './PayrollRun';
import { PenyediaAuth } from '../../lib/auth';
import type { RunBaca } from '../../lib/payroll-api';

vi.mock('../../komponen/SaklarNominal', async () => import('../../komponen/saklar-nominal-terbuka'));

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

const BARIS = { user_id: 'u1', nama: 'Kru Satu', hadir: 20, hari_kerja: 24, hari_dibayar: 22, telat_kali: 1, alpa_hari: 2, sumber_hadir: 'absensi', rincian_hadir: { cuti: 2 }, uang_makan: 400000, hari_makan: 20, masa_kerja_bulan: 12, pokok: 3000000, bpjs_karyawan: { total: 0 }, bpjs_perusahaan: { total: 0 }, thp: 3000000 };

function run(over: Record<string, unknown> = {}) {
  return { bulan: '2026-11', status: 'BELUM', sidik_draf: 's', disetujui_finance: false, disetujui_finance_oleh: '', catatan_finance: '', kunci_oleh: '', baris: [BARIS], total_thp: 3000000, jumlah_baris: 1, draf_berubah: false, masukan: { baris: [], hari_raya: '' }, ...over };
}

const HR = { lingkup: 'semua', bolehKelola: true, bolehFinance: false, perhatian: [] };
const FINANCE = { lingkup: 'sendiri', bolehKelola: false, bolehFinance: true, perhatian: [] };

function tampil(awal: Record<string, unknown>, today: Record<string, unknown> = HR) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/hris/me/today')) return json(today);
    if (init?.method === 'POST') return json({ bulan: '2026-11', status: 'DRAF', disetujui_finance: false, catatan_finance: '' });
    if (u.includes('/hris/payroll/pengaturan')) return json({ versi: 1, thrHMinus: 7 });
    if (u.includes('/hris/payroll/run/')) return json(awal);
    return json(null);
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PayrollRun />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PayrollRun', () => {
  it('membuka layar tidak menulis apa pun', async () => {
    const f = tampil(run());
    await screen.findAllByText('Kru Satu');
    expect(f.mock.calls.every(([, i]) => (i?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('menampilkan angka absensi dan rinciannya', async () => {
    tampil(run());
    expect(await screen.findByText(/cuti 2 · uang makan Rp400\.000 \(20 hari\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /sesuaikan kru satu|sesuaikan/i }));
    expect(screen.getByLabelText('Hadir Kru Satu')).toHaveValue(20);
    expect(screen.getByLabelText('Dibayar Kru Satu')).toHaveValue(22);
  });

  it('Susun draf hanya mengirim angka yang diubah HR', async () => {
    const f = tampil(run());
    fireEvent.click(await screen.findByRole('button', { name: /sesuaikan kru satu|sesuaikan/i }));
    fireEvent.change(screen.getByLabelText('Alpa Kru Satu'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Selesai' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    const [baris] = JSON.parse(String(post[1]?.body)).baris;
    expect(baris).toMatchObject({ user_id: 'u1', alpa_hari: 3, hadir: null, hari_kerja: null, prorata_hari: null });
  });

  it('bonus yang ditambahkan ikut terkirim saat Susun draf', async () => {
    const f = tampil(run());
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 2: Bonus & potongan' }));
    fireEvent.change(await screen.findByLabelText('Kru bonus atau potongan'), { target: { value: 'u1' } });
    fireEvent.change(screen.getByLabelText('Keterangan'), { target: { value: 'Bonus event' } });
    fireEvent.change(screen.getByLabelText(/nominal/i), { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(screen.getByText(/Kru Satu · Bonus event/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body)).baris[0].tambahan).toEqual([{ nama: 'Bonus event', nominal: 500000 }]);
  });

  it('kompensasi sisa cuti hanya masuk setelah ditambahkan HR', async () => {
    const f = tampil(run({ keluar_bulan_ini: [{ user_id: 'u1', nama: 'Kru Satu', tanggal_keluar: '2026-11-15', sisa_cuti: 3, upah_harian: 100000, usulan_kompensasi: 300000 }] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 2: Bonus & potongan' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tambahkan kompensasi' }));
    expect(screen.getByText('Kompensasi ditambahkan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body)).baris[0].tambahan[0]).toMatchObject({ nominal: 300000, kompensasi_cuti_hari: 3 });
  });

  it('kru tanpa jadwal diperingatkan', async () => {
    tampil(run({ baris: [{ ...BARIS, sumber_hadir: 'bawaan' }] }));
    expect(await screen.findByText(/1 kru tidak punya jadwal/)).toBeTruthy();
    expect(screen.getByText('Tanpa jadwal')).toBeTruthy();
  });

  it('karyawan tanpa struktur diperingatkan dengan tautan ke formnya', async () => {
    tampil(run({ peringatan: { tanpa_struktur: [{ user_id: 'u2', nama: 'Kru Baru' }] } }));
    expect(await screen.findByText('1 karyawan belum punya struktur gaji, jadi tidak ikut gaji bulan ini')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Kru Baru' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Atur struktur gaji massal' }).getAttribute('href')).toBe('/kelola/payroll/struktur/massal');
    fireEvent.click(screen.getByRole('button', { name: 'Lihat 1 nama' }));
    const tautan = screen.getByRole('link', { name: 'Kru Baru' });
    expect(tautan.getAttribute('href')).toBe('/kelola/payroll/struktur?id=u2');
  });

  it('periode diganti lewat tombol bulan, Hari Raya diisi di tahap 2 dan ikut saat susun', async () => {
    const f = tampil(run());
    await screen.findAllByText('Kru Satu');
    const awal = screen.getByRole('group', { name: 'Periode' }).textContent ?? '';
    fireEvent.click(screen.getByRole('button', { name: 'Bulan berikutnya' }));
    await waitFor(() => expect(screen.getByRole('group', { name: 'Periode' }).textContent).not.toBe(awal));
    fireEvent.click(screen.getByRole('button', { name: 'Bulan sebelumnya' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 2: Bonus & potongan' }));
    fireEvent.change(screen.getByLabelText('Hari Raya'), { target: { value: '2027-03-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body)).hari_raya).toBe('2027-03-20');
  });

  it('kru keluar pertengahan bulan menampilkan hari aktifnya', async () => {
    tampil(run({ baris: [{ ...BARIS, rincian_hadir: { hari_aktif: 15, hari_bulan: 30 } }] }));
    expect(await screen.findByText(/aktif 15 dari 30 hari/)).toBeTruthy();
  });

  it('Pakai absensi membuang ubahan yang tersimpan', async () => {
    const f = tampil(run({ baris: [{ ...BARIS, sumber_hadir: 'manual' }], masukan: { baris: [{ user_id: 'u1', hadir: 10 }], hari_raya: '' } }));
    fireEvent.click(await screen.findByRole('button', { name: /sesuaikan kru satu|sesuaikan/i }));
    fireEvent.click(screen.getByRole('button', { name: /kembalikan ke absensi|pakai absensi/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body)).baris).toEqual([]);
  });

  it('menandai draf yang tidak lagi cocok dengan datanya', async () => {
    tampil(run({ status: 'DRAF', draf_berubah: true }));
    expect((await screen.findAllByText(/berubah sejak draf/i)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 4: Persetujuan' }));
    expect(screen.getByText(/Draf belum disusun atau datanya berubah/)).toBeTruthy();
  });

  it('bulan terkunci tidak bisa diedit dan menawarkan file bank', async () => {
    tampil(run({ status: 'TERKUNCI', kunci_oleh: 'Pemilik' }));
    expect(await screen.findByRole('button', { name: /unduh file bank/i })).toBeTruthy();
    expect(screen.queryByLabelText('Hadir Kru Satu')).toBeNull();
    expect(screen.queryByRole('button', { name: /^susun (ulang )?draf$/i })).toBeNull();
    const slip = screen.getByRole('link', { name: 'Lihat slip Kru Satu' });
    expect(slip.getAttribute('href')).toBe('/kelola/payroll/slip/u1?bulan=2026-11');
  });

  it('bulan yang dibayar lewat Talenta tampil selesai, tanpa file bank, persetujuan, atau rapel', async () => {
    tampil(run({ status: 'TERKUNCI', kunci_oleh: 'Impor Talenta: X', baris: [{ ...BARIS, sumber: 'talenta' }] }));
    expect(await screen.findByText(/sudah dibayar lewat Talenta. Tidak ada yang perlu dikerjakan/)).toBeTruthy();
    expect(screen.queryByText(/Langkah berikutnya/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Tahap 5: Bayar & slip' }).textContent).not.toContain('5');
    expect(screen.getByRole('link', { name: 'Lihat slip Kru Satu' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /unduh file bank/i })).toBeNull();
    expect(screen.queryByRole('list', { name: 'Persetujuan' })).toBeNull();
    expect(screen.queryByLabelText('Kru rapel')).toBeNull();
  });

  it('draf belum terkunci tidak menautkan slip', async () => {
    tampil(run());
    await screen.findAllByText('Kru Satu');
    expect(screen.queryByRole('link', { name: /lihat slip/i })).toBeNull();
  });

  it('membuka bulan lalu, karena gajian tanggal 5 mengerjakan bulan lalu', async () => {
    const f = tampil(run());
    await screen.findAllByText('Kru Satu');
    const k = new Date();
    k.setDate(1);
    k.setMonth(k.getMonth() - 1);
    const harap = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
    expect(f.mock.calls.some(([u]) => String(u).includes(`/hris/payroll/run/${harap}`))).toBe(true);
  });

  it('kolom slip yang nol di semua baris disembunyikan, Pokok dan THP tetap ada', async () => {
    tampil(run({ status: 'DRAF' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 3: Susun draf' }));
    expect(screen.getByRole('columnheader', { name: 'Pokok' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Gaji bersih' })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Tunj. jabatan' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Denda' })).toBeNull();
    expect(screen.queryByText('−Rp0')).toBeNull();
  });

  it('kolom denda muncul begitu ada nilainya, dan baris nol tetap Rp0', async () => {
    tampil(run({ status: 'DRAF', baris: [
      { ...BARIS, denda_telat: 1000, denda_alpa: 0 },
      { ...BARIS, user_id: 'u2', nama: 'Kru Dua', denda_telat: 0, denda_alpa: 0 },
    ] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 3: Susun draf' }));
    expect(screen.getByRole('columnheader', { name: 'Denda' })).toBeTruthy();
    expect(screen.queryByText('−Rp0')).toBeNull();
  });

  it('tanpa peran yang boleh disetujui, tidak ada tombol setuju', async () => {
    tampil(run({ status: 'DRAF', peran_saya: [] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 4: Persetujuan' }));
    expect(screen.queryByRole('button', { name: /^setuju sebagai/i })).toBeNull();
    expect(screen.getAllByText('0 dari 3 disetujui').length).toBeGreaterThan(0);
  });

  it('HR melihat catatan pengembalian Finance sebagai peringatan', async () => {
    tampil(run({ catatan_finance: 'Tunjangan transport belum masuk' }));
    expect(await screen.findByText(/Catatan Finance: Tunjangan transport belum masuk/)).toBeTruthy();
  });

  it('Finance tidak mendapat isian draf, hanya menyetujui atau mengembalikan', async () => {
    tampil(run({ status: 'DRAF', peran_saya: ['finance'] }), FINANCE);
    expect(await screen.findByRole('button', { name: 'Setuju sebagai Finance' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^susun (ulang )?draf$/i })).toBeNull();
    expect(screen.queryByLabelText('Hadir Kru Satu')).toBeNull();
    expect(screen.queryByText('Bonus dan potongan')).toBeNull();
    expect(screen.getByRole('button', { name: /kembalikan ke hr/i })).toBeTruthy();
  });

  it('Kembalikan ke HR mengirim catatan wajib', async () => {
    const f = tampil(run({ status: 'DRAF', peran_saya: ['finance'] }), FINANCE);
    fireEvent.click(await screen.findByRole('button', { name: /kembalikan ke hr/i }));
    expect(screen.getByText(/semua persetujuan.*dihapus/i)).toBeTruthy();
    const kirim = screen.getByRole('button', { name: 'Kembalikan' });
    expect(kirim).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Catatan untuk HR'), { target: { value: 'Tunjangan transport belum masuk' } });
    expect(kirim).toBeEnabled();
    fireEvent.click(kirim);
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('/kembalikan'))).toBe(true));
    const panggilan = f.mock.calls.find(([u]) => String(u).includes('/kembalikan'))!;
    expect(JSON.parse(String(panggilan[1]?.body))).toEqual({ catatan: 'Tunjangan transport belum masuk' });
  });

  it('tabel rincian memakai komponen server satu kolom per kode tidak nol, uang makan tersendiri', async () => {
    tampil(run({
      status: 'DRAF',
      baris: [
        {
          ...BARIS,
          komponen: [
            { kode: 'kesehatan', nama: 'TJ Kesehatan', nilai: 250000 },
            { kode: 'proyek', nama: 'TJ Proyek', nilai: 0 },
          ],
          uang_makan: 300000,
        },
      ],
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 3: Susun draf' }));
    // TJ Kesehatan muncul karena bernilai > 0
    expect(screen.getByRole('columnheader', { name: 'TJ Kesehatan' })).toBeTruthy();
    expect(screen.getByText('Rp250.000')).toBeTruthy();
    // TJ Proyek disembunyikan karena nilainya 0 di semua baris
    expect(screen.queryByRole('columnheader', { name: 'TJ Proyek' })).toBeNull();
    // Uang makan terlihat tersendiri
    expect(screen.getByRole('columnheader', { name: 'Uang makan' })).toBeTruthy();
    expect(screen.getByText('Rp300.000')).toBeTruthy();
    // Kolom lama tidak muncul
    expect(screen.queryByRole('columnheader', { name: 'Tunj. jabatan' })).toBeNull();
  });

  it('baris lama tanpa komponen tetap memakai kolom lama', async () => {
    tampil(run({
      status: 'DRAF',
      baris: [
        {
          ...BARIS,
          tunjangan_jabatan: 500000,
          transport_makan: 200000,
          tunjangan_kehadiran: 150000,
          uang_makan: 0,
        },
      ],
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 3: Susun draf' }));
    expect(screen.getByRole('columnheader', { name: 'Tunj. jabatan' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Transport + makan' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Tunj. kehadiran' })).toBeTruthy();
    expect(screen.getByText('Rp500.000')).toBeTruthy();
  });

  it('menampilkan petunjuk service charge dan unpaid training', async () => {
    tampil(run());
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 2: Bonus & potongan' }));
    expect(await screen.findByText(/Service charge diisi di sini per bulan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 1: Periksa hadir' }));
    fireEvent.click(await screen.findByRole('button', { name: /sesuaikan kru satu|sesuaikan/i }));
    expect(screen.getByText(/isi 0 untuk unpaid training saat mundur di minggu pertama/i)).toBeTruthy();
    const inputDibayar = screen.getByLabelText('Dibayar Kru Satu');
    expect(inputDibayar.getAttribute('title')).toBe('Isi 0 untuk unpaid training saat mundur di minggu pertama');
  });

  it('hitungTahapAktif membuka tahap 3 saat draf sudah disetujui lalu berubah, lewat tampilan', async () => {
    tampil(run({ status: 'REVIEW', disetujui_finance: true, draf_berubah: true }));
    expect((await screen.findAllByText(/Draf perlu disusun ulang/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Tahap 3: Susun draf' })).toHaveAttribute('aria-current', 'step');
  });

  it('Tahap 3 tidak menampilkan THP sebelum draf pertama', async () => {
    tampil(run({ status: 'BELUM' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 3: Susun draf' }));
    expect(await screen.findByText('Draf Gaji Belum Disusun')).toBeTruthy();
    expect(screen.queryByText(/Total Gaji Bersih/i)).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Gaji bersih' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Susun draf' })).toBeTruthy();
  });

  it('panel usulan pencairan cuti mengirim tambahan saat Susun draf dan tersembunyi saat kosong', async () => {
    const f = tampil(run({
      pencairan_cuti: [{
        user_id: 'u1',
        nama: 'Kru Satu',
        sisa_akhir_tahun: 5,
        batas: 2,
        hari_usulan: 3,
        upah_harian: 100000,
        usulan: 300000,
        ditambahkan: false,
      }],
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 2: Bonus & potongan' }));
    expect(await screen.findByRole('region', { name: /Usulan pencairan sisa cuti/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tambahkan ke Slip/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(JSON.parse(String(post[1]?.body)).baris[0].tambahan).toEqual([
      { nama: 'Pencairan sisa cuti', nominal: 300000, kompensasi_cuti_hari: 3 },
    ]);

    cleanup();
    tampil(run({ pencairan_cuti: [] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 2: Bonus & potongan' }));
    expect(screen.queryByRole('region', { name: /Usulan pencairan sisa cuti/i })).toBeNull();
  });
});

describe('PayrollRun persetujuan paralel', () => {
  const HR_OWNER = { lingkup: 'semua', bolehKelola: true, bolehFinance: false, perhatian: [] };
  const AT = 1763100000; // 14 Nov 2025 13.00 WIB
  const sudah = (oleh: string) => ({ oleh, at: AT });

  const postKe = (f: ReturnType<typeof tampil>, bagian: string) =>
    f.mock.calls.find(([u, i]) => i?.method === 'POST' && String(u).includes(bagian));

  async function bukaTahap4() {
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 4: Persetujuan' }));
  }

  it('menampilkan tiga kartu dengan status menunggu atau disetujui beserta waktu WIB', async () => {
    tampil(run({ status: 'REVIEW', persetujuan: { hr: sudah('Sari'), finance: null, owner: null } }));
    await bukaTahap4();
    const hr = screen.getByRole('listitem', { name: 'Persetujuan HR' });
    expect(hr.textContent).toMatch(/Disetujui Sari · 14 Nov 2025 13\.00 WIB/);
    expect(screen.getByRole('listitem', { name: 'Persetujuan Finance' }).textContent).toMatch(/Menunggu/);
    expect(screen.getByRole('listitem', { name: 'Persetujuan Owner' }).textContent).toMatch(/Menunggu/);
    expect(screen.getAllByText('1 dari 3 disetujui').length).toBeGreaterThan(0);
  });

  it('dua peran memberi dua tombol terpisah, dan setuju mengirim peran serta sidik yang tampil', async () => {
    const f = tampil(run({ status: 'DRAF', sidik_draf: 'abc123', peran_saya: ['hr', 'owner'] }), HR_OWNER);
    await bukaTahap4();
    expect(screen.getByRole('button', { name: 'Setuju sebagai HR' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Setuju sebagai Finance' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Setuju sebagai Owner' }));
    await waitFor(() => expect(postKe(f, '/setuju')).toBeTruthy());
    expect(JSON.parse(String(postKe(f, '/setuju')![1]?.body))).toEqual({ peran: 'owner', sidik: 'abc123' });
  });

  it('persetujuan terakhir meminta konfirmasi yang menyebut bulannya, dan baru terkirim setelah dikonfirmasi', async () => {
    const f = tampil(
      run({ status: 'REVIEW', peran_saya: ['owner'], persetujuan: { hr: sudah('Sari'), finance: sudah('Budi'), owner: null } }),
      HR_OWNER,
    );
    await bukaTahap4();
    fireEvent.click(screen.getByRole('button', { name: 'Setuju sebagai Owner' }));
    expect(postKe(f, '/setuju')).toBeUndefined();
    expect(await screen.findByText(/gaji [A-Z][a-z]+ \d{4} langsung terkunci/)).toBeTruthy();
    expect(screen.getByText(/tidak bisa dibatalkan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Setujui sebagai Owner dan kunci/ }));
    await waitFor(() => expect(postKe(f, '/setuju')).toBeTruthy());
  });

  it('persetujuan yang bukan terakhir langsung terkirim tanpa dialog', async () => {
    const f = tampil(run({ status: 'DRAF', peran_saya: ['hr'] }), HR_OWNER);
    await bukaTahap4();
    fireEvent.click(screen.getByRole('button', { name: 'Setuju sebagai HR' }));
    await waitFor(() => expect(postKe(f, '/setuju')).toBeTruthy());
    expect(screen.queryByText(/langsung terkunci/)).toBeNull();
  });

  it('409 sidik_berubah memuat ulang run dan memberi tahu draf berubah', async () => {
    let bacaRun = 0;
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/hris/me/today')) return json(HR_OWNER);
      if (init?.method === 'POST')
        return new Response(JSON.stringify({ error: { code: 'sidik_berubah', message: 'x' } }), { status: 409 });
      if (u.includes('/hris/payroll/pengaturan')) return json({ versi: 1, thrHMinus: 7 });
      if (u.includes('/hris/payroll/run/')) {
        bacaRun += 1;
        return json(run({ status: 'DRAF', peran_saya: ['hr'] }));
      }
      return json(null);
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <PayrollRun />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await bukaTahap4();
    const sebelum = bacaRun;
    fireEvent.click(screen.getByRole('button', { name: 'Setuju sebagai HR' }));
    expect(await screen.findByText(/Draf berubah sejak Anda membukanya/)).toBeTruthy();
    await waitFor(() => expect(bacaRun).toBeGreaterThan(sebelum));
  });

  it('kegagalan prasyarat kunci menjelaskan bahwa tidak ada yang tersimpan', async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/hris/me/today')) return json(HR_OWNER);
      if (init?.method === 'POST')
        return new Response(JSON.stringify({ error: { code: 'antrean_penuh', message: 'Masih ada antrean.' } }), { status: 422 });
      if (u.includes('/hris/payroll/pengaturan')) return json({ versi: 1, thrHMinus: 7 });
      if (u.includes('/hris/payroll/run/'))
        return json(run({ status: 'REVIEW', peran_saya: ['owner'], persetujuan: { hr: sudah('Sari'), finance: sudah('Budi'), owner: null } }));
      return json(null);
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <PayrollRun />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    await bukaTahap4();
    fireEvent.click(screen.getByRole('button', { name: 'Setuju sebagai Owner' }));
    fireEvent.click(await screen.findByRole('button', { name: /Setujui sebagai Owner dan kunci/ }));
    expect(await screen.findByText(/Persetujuan ini tidak tersimpan/)).toBeTruthy();
  });

  it('tombol persetujuan terakhir tertahan selama antrean kunci belum kosong, dengan tautan ke layarnya', async () => {
    tampil(
      run({
        status: 'REVIEW',
        peran_saya: ['owner'],
        persetujuan: { hr: sudah('Sari'), finance: sudah('Budi'), owner: null },
        prasyarat: [{ kode: 'pengajuan_menunggu', jumlah: 2, pesan: '2 cuti/PH/izin menunggu putusan.' }],
      }),
      HR_OWNER,
    );
    await bukaTahap4();
    expect(screen.getByRole('button', { name: 'Setuju sebagai Owner' })).toBeDisabled();
    expect(screen.getByRole('link', { name: /2 cuti\/PH\/izin/ }).getAttribute('href')).toBe('/kelola/keputusan?jenis=pengajuan');
  });

  it('susun ulang saat persetujuan ada meminta konfirmasi dulu', async () => {
    const f = tampil(
      run({ status: 'REVIEW', persetujuan: { hr: sudah('Sari'), finance: null, owner: null } }),
      HR_OWNER,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Tahap 3: Susun draf' }));
    fireEvent.click(screen.getByRole('button', { name: /^susun (ulang )?draf$/i }));
    expect(await screen.findByText(/semua persetujuan dihapus/)).toBeTruthy();
    expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Susun ulang' }));
    await waitFor(() => expect(f.mock.calls.some(([u, i]) => i?.method === 'POST' && String(u).includes('/susun'))).toBe(true));
  });

  it('tidak ada lagi tombol atau endpoint kunci', async () => {
    const f = tampil(run({ status: 'REVIEW', persetujuan: { hr: sudah('Sari'), finance: sudah('Budi'), owner: null } }), HR_OWNER);
    await bukaTahap4();
    expect(screen.queryByRole('button', { name: /kunci gaji bulan ini/i })).toBeNull();
    expect(f.mock.calls.some(([u]) => String(u).includes('/kunci'))).toBe(false);
  });
});

describe('PayrollRun pergantian gaji', () => {
  const TERTAHAN = { tanggal: '2026-11-22', alasan: 'prorata_hari', pesan: 'Gaji berubah mulai 22 November 2026, tetapi baris ini punya isian prorata hari. Sebulan penuh dihitung dengan paket gaji lama.' };

  it('baris yang dibagi per tanggal diberi penanda tanggal', async () => {
    tampil(run({ baris: [{ ...BARIS, pergantian_gaji: { tanggal: '2026-11-22' } }] }));
    expect(await screen.findByText('Gaji berubah mulai 22 November 2026')).toBeTruthy();
    expect(screen.queryByText('Gaji lama sebulan penuh')).toBeNull();
  });

  it('baris yang tidak bisa dibagi diberi penanda dan peringatan dengan pesan servernya', async () => {
    tampil(run({
      baris: [{ ...BARIS, pergantian_gaji_tertahan: TERTAHAN }],
      peringatan: { tanpa_struktur: [], pergantian_gaji: [{ user_id: 'u1', nama: 'Kru Satu', ...TERTAHAN }] },
    }));
    expect(await screen.findByText('Gaji lama sebulan penuh')).toBeTruthy();
    expect(screen.getByText(/1 karyawan berganti gaji bulan ini, tetapi harinya tidak bisa dibagi per tanggal/)).toBeTruthy();
    expect(screen.getByText(/Sebulan penuh dihitung dengan paket gaji lama/)).toBeTruthy();
  });

  it('tanpa pergantian tidak ada penanda atau peringatan', async () => {
    tampil(run());
    await screen.findAllByText('Kru Satu');
    expect(screen.queryByText(/Gaji berubah mulai/)).toBeNull();
    expect(screen.queryByText(/berganti gaji bulan ini/)).toBeNull();
  });
});

describe('barisSusun', () => {
  it('mengirim bonus dan potongan yang diubah, dan menjaga yang tersimpan', () => {
    const r = { baris: [{ kru: 'u1' }], masukan: { baris: [{ user_id: 'u1', tambahan: [{ nama: 'Lama', nominal: 1 }] }], hari_raya: '' } } as never;
    expect(barisSusun(r, {})[0]).toMatchObject({ tambahan: [{ nama: 'Lama', nominal: 1 }], potongan_lain: null });
    const ubah = { u1: { tambahan: [], potongan: [{ nama: 'Seragam', nominal: 5 }] } };
    expect(barisSusun(r, {}, new Set(), ubah)[0]).toMatchObject({ tambahan: null, potongan_lain: [{ nama: 'Seragam', nominal: 5 }] });
  });

  const slip = {} as RunBaca['baris'][number]['slip'];
  const dasar = { bulan: 'b', status: 'DRAF', sidik_draf: '', persetujuan: { hr: null, finance: null, owner: null }, peran_saya: [], disetujui_finance: false, disetujui_finance_oleh: '', catatan_finance: '', kunci_oleh: '', total_thp: 0, draf_berubah: false, peringatan: { tanpaStruktur: [], pergantianGaji: [] }, prasyarat: [], keluarBulanIni: [], pencairanCuti: [], dariTalenta: false };
  const b = { tambahan: [], potonganLain: [], kru: 'u1', nama: 'K', bank: '', rekening: '', slip, hariMakanSlip: 0, hadir: 26, hariKerja: 26, hariDibayar: 26, telat: 0, alpa: 0, masaKerja: 6, sumberHadir: 'absensi' as const, rincianHadir: {}, uangMakan: 0, hariMakan: 0 };

  it('baris tanpa ubahan tidak dikirim, jadi tetap mengikuti absensi', () => {
    const r = { ...dasar, baris: [b], masukan: { baris: [], hari_raya: '' } } as unknown as RunBaca;
    expect(barisSusun(r, {})).toEqual([]);
  });

  it('ubahan lama tetap ikut saat disusun ulang', () => {
    const r = { ...dasar, baris: [b], masukan: { baris: [{ user_id: 'u1', masa_kerja_bulan: 6, alpa_hari: 1 }], hari_raya: '' } } as unknown as RunBaca;
    expect(barisSusun(r, {})[0]).toMatchObject({ masa_kerja_bulan: 6, alpa_hari: 1 });
  });

  it('menyimpan isian orang di halaman lain, bukan hanya baris yang tampil', () => {
    const r = { ...dasar, baris: [b], kru: [{ kru: 'u1', nama: 'K' }, { kru: 'u2', nama: 'L' }], masukan: { baris: [{ user_id: 'u2', alpa_hari: 2 }], hari_raya: '' } } as unknown as RunBaca;
    expect(barisSusun(r, {})).toMatchObject([{ user_id: 'u2', alpa_hari: 2 }]);
  });

  it('kembali ke absensi membuang kehadiran tapi menjaga masa kerja', () => {
    const r = { ...dasar, baris: [b], masukan: { baris: [{ user_id: 'u1', masa_kerja_bulan: 6, alpa_hari: 1 }], hari_raya: '' } } as unknown as RunBaca;
    expect(barisSusun(r, {}, new Set(['u1']))[0]).toMatchObject({ masa_kerja_bulan: 6, alpa_hari: null });
  });
});
