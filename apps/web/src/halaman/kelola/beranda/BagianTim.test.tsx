import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { BagianTim } from './BagianTim';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { headers: { 'Content-Type': 'application/json' } });
}

const dasbor = {
  per_tanggal: '2026-11-10', divisi: null, jenis: 'SEMUA' as const,
  pilihan_divisi: [{ kode: 'BAR', nama: 'Bar' }],
  aktif: { total: 52, karyawan: 40, pekerja_harian: 12 },
  gender: [
    { kunci: 'L', label: 'Laki-laki', jumlah: 30 },
    { kunci: 'P', label: 'Perempuan', jumlah: 19 },
    { kunci: 'KOSONG', label: 'Belum diisi', jumlah: 3 },
  ],
  lama_kerja: { kelompok: [
    { kunci: 'LT1', label: '< 1 tahun', jumlah: 24 },
    { kunci: '1_3', label: '1 sampai 3 tahun', jumlah: 18 },
    { kunci: '3_5', label: '3 sampai 5 tahun', jumlah: 6 },
    { kunci: 'GT5', label: '> 5 tahun', jumlah: 2 },
    { kunci: 'BELUM_KERJA', label: 'Belum pernah kerja', jumlah: 1 },
    { kunci: 'KOSONG', label: 'Belum diisi', jumlah: 1 },
  ], rata_rata_bulan: 19 },
  job_level: [
    { kunci: 'level-1', label: 'Staff', jumlah: 22 },
    { kunci: 'PEKERJA_HARIAN', label: 'Pekerja Harian', jumlah: 12 },
    { kunci: 'KOSONG', label: 'Tanpa jabatan', jumlah: 1 },
  ],
  status_kerja: [
    { kunci: 'TETAP', label: 'Tetap', jumlah: 3 },
    { kunci: 'KONTRAK', label: 'Kontrak', jumlah: 27 },
    { kunci: 'PROBATION', label: 'Probation', jumlah: 6 },
    { kunci: 'MAGANG', label: 'Magang', jumlah: 3 },
    { kunci: 'PEKERJA_HARIAN', label: 'Pekerja Harian', jumlah: 12 },
    { kunci: 'KOSONG', label: 'Belum diisi', jumlah: 1 },
  ],
  peringatan: [],
};

function tampil(peran: string, tim: (url: string) => Response | Promise<Response> = () => json(dasbor)) {
  const panggilan: string[] = [];
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/hris/me/today')) return json({ lingkup: peran, tgl: '2026-11-10', perhatian: [] });
    if (url.includes('/hris/kelola/dasbor/tim')) {
      panggilan.push(url);
      return tim(url);
    }
    return json([]);
  }) as never;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={client}><PenyediaAuth><BagianTim /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
  return panggilan;
}

describe('BagianTim', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('menampilkan kartu, bucket sesuai urutan, data kosong, dan persentase lokal', async () => {
    tampil('semua');
    const labelGender = await screen.findByRole('img', { name: 'Laki-laki 30, Perempuan 19, Belum diisi 3' });
    expect(labelGender).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Orang aktif', 'Gender', 'Lama kerja', 'Job level', 'Status kerja',
    ]);
    expect(screen.getByText('57,7%')).toBeTruthy();
    expect(screen.getAllByText('5,8%').length).toBeGreaterThan(0);
    expect(screen.getByText('Lengkapi 3 data')).toHaveAttribute('href', '/kelola/karyawan');
    expect(screen.getByText('Belum pernah kerja')).toBeTruthy();
    expect(screen.getAllByText('Belum diisi').length).toBeGreaterThan(0);
    expect(screen.getByText('Rata-rata 1 tahun 7 bulan. Karyawan dari tanggal gabung, Pekerja Harian dari hari pertama kerja.')).toBeTruthy();
    const status = screen.getByRole('img', { name: 'Tetap 3, Kontrak 27, Probation 6, Magang 3, Pekerja Harian 12, Belum diisi 1' });
    expect(status).toBeTruthy();
    expect(screen.getByText('Tanpa jabatan')).toBeTruthy();
  });

  it('tetap menampilkan bucket kosong meski server tidak mengirimkannya', async () => {
    tampil('semua', () => json({
      ...dasbor,
      gender: dasbor.gender.filter((item) => item.kunci !== 'KOSONG'),
      lama_kerja: { ...dasbor.lama_kerja, kelompok: dasbor.lama_kerja.kelompok.filter((item) => !['KOSONG', 'BELUM_KERJA'].includes(item.kunci)) },
      job_level: dasbor.job_level.filter((item) => item.kunci !== 'KOSONG'),
      status_kerja: dasbor.status_kerja.filter((item) => item.kunci !== 'KOSONG'),
    }));
    expect(await screen.findByRole('img', { name: 'Laki-laki 30, Perempuan 19, Belum diisi 0' })).toBeTruthy();
    expect(screen.getByText('Belum pernah kerja')).toBeTruthy();
    expect(screen.getByText('Tanpa jabatan')).toBeTruthy();
  });

  it('meminta ulang ringkasan saat chip divisi dipilih', async () => {
    const calls = tampil('semua');
    fireEvent.click(await screen.findByRole('button', { name: 'Bar' }));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(calls[1]).toContain('?divisi=BAR&jenis=SEMUA');
  });

  it('menampilkan kesalahan dan mencoba ulang', async () => {
    let gagal = true;
    const calls = tampil('semua', () => {
      if (gagal) return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Gagal' } }), { status: 500 });
      return json(dasbor);
    });
    expect(await screen.findByRole('alert')).toBeTruthy();
    gagal = false;
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByRole('heading', { name: 'Orang aktif' })).toBeTruthy();
    expect(calls.length).toBe(2);
  });

  it.each(['sendiri', 'divisi'])('tidak menampilkan bagian Tim atau fetch untuk lingkup %s', async (peran) => {
    const calls = tampil(peran);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Tim' })).toBeNull());
    expect(calls).toHaveLength(0);
  });
});
