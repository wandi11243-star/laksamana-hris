import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PengaturanGaji } from './PengaturanGaji';
import { PenyediaAuth } from '../../../lib/auth';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const PENGATURAN = {
  versi: 3, tarifLemburJam: 10000, maksLemburJamHari: 4, pembagiJam: 173, overtimeLeaveJam: 10,
  overtimeLeaveBerlakuBulan: 3, hariKerjaSebulan: 26, pembulatan: 'ratusan', thrHMinus: 7,
  bankUtama: 'BCA', daftarBank: ['BCA', 'BRI'], plafonKlaim: { bbm: 0, parkir: 0, atk: 0, medis: 0, dinas: 0 },
  dendaProbation: { aktif: true, telatPerKejadian: 0, alpaPerHari: 0 }, pajakAktif: false, bpjsAktif: false,
  jabatanEligible: [], terPerTahun: [], bpjsPerTahun: [], komponenGaji: [],
};

beforeEach(() => {
  localStorage.setItem('hris_token', 'token_uji');
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/hris/payroll/pengaturan')) return json(PENGATURAN);
    if (u.includes('/hris/me/today')) return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
    return json({});
  }) as never;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PengaturanGaji />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}

async function bukaHariKerja() {
  tampil();
  await screen.findByText(/Berapa hari kerja sebulan/);
  const [ubahHariKerja] = await screen.findAllByRole('button', { name: 'Ubah' });
  if (!ubahHariKerja) throw new Error('Tombol Ubah tidak ditemukan');
  await waitFor(() => expect((ubahHariKerja as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(ubahHariKerja);
  await screen.findByText('Ubah Hari Kerja & Pembulatan');
}

describe('PengaturanGaji: konfirmasi buang perubahan', () => {
  it('menutup editor tanpa konfirmasi bila tidak ada yang diubah', async () => {
    await bukaHariKerja();
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByText('Ubah Hari Kerja & Pembulatan')).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('meminta konfirmasi bila isian sudah diubah', async () => {
    await bukaHariKerja();
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(await screen.findByRole('alertdialog', { name: 'Buang perubahan?' })).toBeTruthy();
  });
});
