import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImporGajiTalenta } from './ImporGajiTalenta';

const selesai = vi.fn();
let tersimpan: string | null = null;
let kiriman: FormData[] = [];

beforeEach(() => {
  tersimpan = null;
  kiriman = [];
  selesai.mockReset();
  global.fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const fd = init.body as FormData;
    kiriman.push(fd);
    return new Response(JSON.stringify({ data: {
      bulan: fd.get('bulan') ?? '2026-01', periode_berkas: '2026-01', tersimpan, jumlah_orang: 42, total: 93304356, baris: [],
    } }));
  }) as never;
  render(<QueryClientProvider client={new QueryClient()}><ImporGajiTalenta tutup={vi.fn()} selesai={selesai} /></QueryClientProvider>);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const pilih = () => fireEvent.change(screen.getByLabelText(/Laporan gaji Talenta/), { target: { files: [new File(['x'], 'gaji.xlsx')] } });
const gantiBulan = (v: string) => fireEvent.change(screen.getByLabelText('Simpan sebagai gaji bulan'), { target: { value: v } });

describe('ImporGajiTalenta', () => {
  it('memeriksa dulu tanpa menyimpan, total tersamar sampai tombol mata ditekan', async () => {
    pilih();
    expect(await screen.findByText(/42 orang/)).toBeTruthy();
    expect(kiriman.map((f) => f.get('simpan'))).toEqual(['0']);
    expect(screen.queryByText('Rp93.304.356')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat total gaji di berkas' }));
    expect(screen.getByText('Rp93.304.356')).toBeTruthy();
  });

  it('bulan yang beda dari judul berkas diberi peringatan lalu disimpan sesuai pilihan', async () => {
    pilih();
    await screen.findByText(/42 orang/);
    gantiBulan('2025-12');
    expect(await screen.findByText(/Judul berkas Januari 2026, tapi akan disimpan sebagai Desember 2025/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Desember 2025' }));
    await waitFor(() => expect(selesai).toHaveBeenCalledTimes(1));
    const akhir = kiriman[kiriman.length - 1];
    expect([akhir?.get('bulan'), akhir?.get('simpan')]).toEqual(['2025-12', '1']);
  });

  it('bulan yang sudah disusun di HRIS tidak bisa disimpan', async () => {
    tersimpan = 'sistem';
    pilih();
    expect(await screen.findByText(/sudah disusun di HRIS/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Simpan' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
