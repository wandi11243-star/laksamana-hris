import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SlipGaji } from './SlipGaji';
import { PenyediaAuth } from '../lib/auth';
import { hitungGaji } from '../lib/payroll/hitung';
import { getPengaturan } from '../lib/payroll-store/pengaturan';
import { kunciRun, simpanSlip, simpanStruktur, strukturDummy } from '../lib/payroll-store/simpan';

// Crew ESS slip: read-only own slip from the locked snapshot (Task 7).
// Dummy salary only (Rp 3jt basic pay) — never a real figure.

const BULAN = '2026-10';
const KRU = 'kru1';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

function kunciSnapshot() {
  simpanStruktur(KRU, strukturDummy());
  const slip = hitungGaji(
    {
      ...strukturDummy(),
      hadir: 26,
      hariKerja: 26,
      lemburJam: 0,
      klaimDisetujui: 0,
      alpaHari: 0,
      sakitHari: 0,
      telatKali: 0,
      statusKaryawan: 'tetap',
      rapel: 0,
      bulan: BULAN,
      tahun: 2026,
    },
    getPengaturan(),
  );
  simpanSlip(BULAN, [slip]);
  kunciRun(BULAN, 'Pemilik', { idempotencyKey: 'tes-slip-7' });
  localStorage.setItem(
    'hris_payroll_snapshot_v1',
    JSON.stringify({ [BULAN]: { [KRU]: { nama: KRU, bank: 'BCA', rekening: '123', slip, userId: KRU } } }),
  );
}

// Server user_id differs from the locally typed structure id: the frozen row
// carries userId so the crew still resolves to their own slip (P1 proof).
function kunciSnapshotBedaId() {
  const lokal = 'kru-lokal';
  const server = 'srv-9';
  simpanStruktur(lokal, strukturDummy());
  const slip = hitungGaji(
    {
      ...strukturDummy(),
      hadir: 26,
      hariKerja: 26,
      lemburJam: 0,
      klaimDisetujui: 0,
      alpaHari: 0,
      sakitHari: 0,
      telatKali: 0,
      statusKaryawan: 'tetap',
      rapel: 0,
      bulan: BULAN,
      tahun: 2026,
    },
    getPengaturan(),
  );
  simpanSlip(BULAN, [slip]);
  kunciRun(BULAN, 'Pemilik', { idempotencyKey: 'tes-slip-beda-id' });
  localStorage.setItem(
    'hris_payroll_snapshot_v1',
    JSON.stringify({ [BULAN]: { [lokal]: { nama: 'Nama Kru', bank: 'BCA', rekening: '123', slip, userId: server } } }),
  );
  return server;
}

function tampil(awal = '/slip', siapa: { id: string; nama: string } = { id: KRU, nama: KRU }) {
  global.fetch = vi.fn(async () =>
    json({ siapa, lingkup: 'sendiri', bolehKelola: false, perhatian: [] }),
  ) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[awal]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/slip" element={<SlipGaji bulanAwal={BULAN} />} />
            <Route path="/slip/:kruId" element={<SlipGaji bulanAwal={BULAN} />} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('hris_token', 'tes');
  localStorage.setItem('hris_nama', KRU);
  kunciSnapshot();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SlipGaji', () => {
  it('slip tampilkan THP bulat', async () => {
    tampil();
    expect(await screen.findAllByText(/total diterima/i)).toBeTruthy();
  });

  it('lencana bulan + terkunci dan tombol cetak, tanpa tombol ubah', async () => {
    tampil();
    expect(await screen.findByText(BULAN)).toBeTruthy();
    expect(screen.getByText(/terkunci/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /cetak|unduh/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /ubah/i })).toBeNull();
  });

  it('slip orang lain ditolak 403', async () => {
    tampil('/slip/kru-lain');
    expect(await screen.findByText(/403|ditolak/i)).toBeTruthy();
    expect(screen.queryByText(/total diterima/i)).toBeNull();
  });

  it('cocok via user_id server walau id lokal beda', async () => {
    localStorage.clear();
    localStorage.setItem('hris_token', 'tes');
    localStorage.setItem('hris_nama', 'Nama Kru');
    const server = kunciSnapshotBedaId();
    tampil('/slip', { id: server, nama: 'Nama Kru' });
    expect(await screen.findAllByText(/total diterima/i)).toBeTruthy();
    expect(screen.queryByText(/403|ditolak/i)).toBeNull();
  });

  it('fallback arsip run ditandai tak-terverifikasi', async () => {
    localStorage.setItem('hris_payroll_snapshot_v1', '{}');
    tampil();
    expect(await screen.findAllByText(/total diterima/i)).toBeTruthy();
    expect(screen.getByText(/tak-terverifikasi/i)).toBeTruthy();
  });

  it('fallback ditolak bila jumlah baris arsip beda', async () => {
    const mentah = JSON.parse(localStorage.getItem('hris_payroll_v1') ?? '{}') as {
      runs: Record<string, { slips: unknown[]; snapshot?: unknown[] }>;
    };
    const run = mentah.runs[BULAN];
    if (run === undefined) throw new Error('run uji tidak ada');
    run.slips = [run.slips[0], run.slips[0]];
    run.snapshot = [run.slips[0], run.slips[0]];
    localStorage.setItem('hris_payroll_v1', JSON.stringify(mentah));
    localStorage.setItem('hris_payroll_snapshot_v1', '{}');
    tampil();
    expect(await screen.findByText(/belum ada slip/i)).toBeTruthy();
    expect(screen.queryByText(/total diterima/i)).toBeNull();
  });
});
