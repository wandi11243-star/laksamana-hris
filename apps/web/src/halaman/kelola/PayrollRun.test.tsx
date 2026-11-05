import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { barisSusun, PayrollRun } from './PayrollRun';
import { PenyediaAuth } from '../../lib/auth';
import type { RunBaca } from '../../lib/payroll-api';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

const BARIS = { user_id: 'u1', nama: 'Kru Satu', hadir: 26, hari_kerja: 26, masa_kerja_bulan: 12, pokok: 3000000, bpjs_karyawan: { total: 0 }, bpjs_perusahaan: { total: 0 }, thp: 3000000 };

function run(over: Record<string, unknown> = {}) {
  return { bulan: '2026-11', status: 'DRAF', sidik_draf: 's', disetujui_finance: false, disetujui_finance_oleh: '', kunci_oleh: '', baris: [BARIS], total_thp: 3000000, jumlah_baris: 1, draf_berubah: false, masukan: { baris: [], hari_raya: '' }, ...over };
}

function tampil(awal: Record<string, unknown>, antrean: unknown[] = []) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST') return json({ bulan: '2026-11', status: 'DRAF', disetujui_finance: false });
    if (u.includes('/hris/lembur')) return json(antrean);
    if (u.includes('/hris/klaim')) return json([]);
    if (u.includes('/hris/payroll/pengaturan')) return json({ versi: 1, thrHMinus: 7 });
    if (u.includes('/hris/payroll/run/')) return json(awal);
    return json(null);
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PayrollRun />
      </PenyediaAuth>
    </QueryClientProvider>,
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

  it('Susun draf mengirim kehadiran yang diketik', async () => {
    const f = tampil(run());
    fireEvent.change(await screen.findByLabelText('Hadir Kru Satu'), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText('Alpa Kru Satu'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /susun draf/i }));
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(String(post[0])).toContain('/run/');
    expect(JSON.parse(String(post[1]?.body)).baris[0]).toMatchObject({ user_id: 'u1', hadir: 20, alpa_hari: 2 });
  });

  it('kunci terkunci sampai disetujui dan antrean kosong', async () => {
    tampil(run({ status: 'REVIEW', disetujui_finance: true, disetujui_finance_oleh: 'Finance' }), [{ id: 'l', status: 'MENUNGGU_HR', bulan_run: '2026-11' }]);
    await waitFor(() => expect(screen.getAllByText(/1 lembur dan 0 klaim/).length).toBeGreaterThan(0));
    expect(screen.getByRole('button', { name: /kunci run/i })).toBeDisabled();
  });

  it('draf yang disetujui dan antrean kosong boleh dikunci', async () => {
    tampil(run({ status: 'REVIEW', disetujui_finance: true, disetujui_finance_oleh: 'Finance' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /kunci run/i })).toBeEnabled());
  });

  it('menandai draf yang tidak lagi cocok dengan datanya', async () => {
    tampil(run({ draf_berubah: true }));
    expect(await screen.findByText(/berubah sejak draf disusun/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /kunci run/i })).toBeDisabled();
  });

  it('bulan terkunci tidak bisa diedit dan menawarkan file bank', async () => {
    tampil(run({ status: 'TERKUNCI', kunci_oleh: 'Pemilik' }));
    expect(await screen.findByRole('button', { name: /unduh file bank/i })).toBeTruthy();
    expect(screen.queryByLabelText('Hadir Kru Satu')).toBeNull();
    expect(screen.queryByRole('button', { name: /susun draf/i })).toBeNull();
  });
});

describe('barisSusun', () => {
  const slip = {} as RunBaca['baris'][number]['slip'];
  const dasar = { bulan: 'b', status: 'DRAF', sidik_draf: '', disetujui_finance: false, disetujui_finance_oleh: '', kunci_oleh: '', total_thp: 0, draf_berubah: false };
  const b = { kru: 'u1', nama: 'K', bank: '', rekening: '', slip, hadir: 26, hariKerja: 26, masaKerja: 6 };

  it('masa kerja tetap kosong selama HR tidak mengubahnya', () => {
    const r = { ...dasar, baris: [b], masukan: { baris: [], hari_raya: '' } } as RunBaca;
    const [m] = barisSusun(r, { u1: { hadir: 26, hariKerja: 26, alpa: 0, telat: 0, masaKerja: 6, thrManual: '' } });
    expect(m?.masa_kerja_bulan).toBeNull();
  });

  it('masa kerja hasil ubahan HR tidak hilang saat disusun ulang', () => {
    const r = { ...dasar, baris: [b], masukan: { baris: [{ user_id: 'u1', masa_kerja_bulan: 6 }], hari_raya: '' } } as RunBaca;
    const [m] = barisSusun(r, { u1: { hadir: 26, hariKerja: 26, alpa: 0, telat: 0, masaKerja: 6, thrManual: '' } });
    expect(m?.masa_kerja_bulan).toBe(6);
  });
});
