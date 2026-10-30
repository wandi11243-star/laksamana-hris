import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SlipGaji } from './SlipGaji';
import { cariBaris } from '../lib/payroll-store/beku';
import { PenyediaAuth } from '../lib/auth';
import { hitungGaji } from '../lib/payroll/hitung';
import { getPengaturan } from '../lib/payroll-store/pengaturan';
import { ambilAuditPayroll, kunciRun, simpanSlip, simpanStruktur, strukturDummy } from '../lib/payroll-store/simpan';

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

// Server id differs from the locally typed structure id and no userId is
// stored anywhere (the local store has no server source): the crew still
// resolves via the EXACT raw display name.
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
    JSON.stringify({ [BULAN]: { [lokal]: { nama: 'Nama Kru', bank: 'BCA', rekening: '123', slip } } }),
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
  it('audit buka slip tanpa nominal THP (I4)', async () => {
    tampil();
    await screen.findAllByText(/total diterima/i);
    const buka = ambilAuditPayroll().filter((a) => a.aksi.startsWith('buka slip'));
    expect(buka.length).toBeGreaterThan(0);
    for (const a of buka) {
      expect(a.ubah.join(' ')).not.toMatch(/\d/);
    }
  });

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

  it('cocok via nama mentah persis walau id server beda', async () => {
    localStorage.clear();
    localStorage.setItem('hris_token', 'tes');
    localStorage.setItem('hris_nama', 'Nama Kru');
    const server = kunciSnapshotBedaId();
    tampil('/slip', { id: server, nama: 'Nama Kru' });
    expect(await screen.findAllByText(/total diterima/i)).toBeTruthy();
    expect(screen.queryByText(/403|ditolak/i)).toBeNull();
  });

  it('gate id beda huruf tetap 403 (exact)', async () => {
    tampil('/slip/KRU1');
    expect(await screen.findByText(/403|ditolak/i)).toBeTruthy();
    expect(screen.queryByText(/total diterima/i)).toBeNull();
  });

  it('tabrakan nama → tak ada slip yang diberi', () => {
    const beku = JSON.parse(localStorage.getItem('hris_payroll_snapshot_v1') ?? '{}') as Record<
      string,
      Record<string, { nama: string }>
    >;
    const baris = beku[BULAN]?.[KRU];
    if (baris === undefined) throw new Error('baris uji tidak ada');
    beku[BULAN] = {
      'kru-a': { ...baris, nama: 'Budi' },
      'kru-b': { ...baris, nama: 'Budi' },
      'kru-c': { ...baris, nama: 'Budi Santoso' },
      'kru-d': { ...baris, nama: 'budi santoso' },
    };
    localStorage.setItem('hris_payroll_snapshot_v1', JSON.stringify(beku));
    // Identical raw names collide → nobody gets a slip.
    expect(cariBaris(BULAN, ['Budi'])).toBeNull();
    // Normalised-only collision (raw matches neither) → nobody gets a slip.
    expect(cariBaris(BULAN, ['BUDI SANTOSO'])).toBeNull();
  });

  it('tanpa salinan per-kru → belum ada slip (tanpa tebak posisional)', async () => {
    localStorage.setItem('hris_payroll_snapshot_v1', '{}');
    tampil();
    expect(await screen.findByText(/belum ada slip/i)).toBeTruthy();
    expect(screen.queryByText(/total diterima/i)).toBeNull();
  });
});
