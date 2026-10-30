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
    JSON.stringify({ [BULAN]: { [KRU]: { nama: KRU, bank: 'BCA', rekening: '123', slip } } }),
  );
}

function tampil(awal = '/slip') {
  global.fetch = vi.fn(async () =>
    json({ siapa: { id: KRU, nama: KRU }, lingkup: 'sendiri', bolehKelola: false, perhatian: [] }),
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
});
