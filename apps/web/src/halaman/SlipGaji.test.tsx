import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SlipGaji } from './SlipGaji';
import { PenyediaAuth } from '../lib/auth';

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

  it('bulan tanpa slip menampilkan keadaan kosong', async () => {
    tampil('/slip', null);
    expect(await screen.findByText('Belum ada slip')).toBeTruthy();
    expect(screen.getByText('Belum terkunci')).toBeTruthy();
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
});
