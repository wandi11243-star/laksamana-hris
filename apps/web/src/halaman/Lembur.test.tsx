import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Lembur } from './Lembur';
import { PenyediaAuth } from '../lib/auth';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

const PENGATURAN = {
  tarifLemburJam: 10000,
  maksLemburJamHari: 4,
  overtimeLeaveJam: 8,
  overtimeLeaveBerlakuBulan: 1,
  plafonKlaim: { BBM: 300000, parkir: 200000, ATK: 100000, medis: 500000, dinas: 500000 },
};

describe('Lembur kalender bulan', () => {
  beforeEach(() => {
    localStorage.setItem('hris_token', 'tes');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function tampil(kalender: () => Response) {
    const f = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes('/hris/calendar')) return kalender();
      if (u.includes('/payroll/pengaturan/kru')) return json(PENGATURAN);
      if (u.includes('/hris/lembur/saya')) return json([]);
      return json({});
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Lembur />
        </PenyediaAuth>
      </QueryClientProvider>,
    );
    return f;
  }

  it('meminta kalender sampai hari terakhir November, bukan tanggal 31', async () => {
    const f = tampil(() => json([]));
    fireEvent.change(await screen.findByLabelText('Tanggal'), { target: { value: '2026-11-10' } });
    await waitFor(() =>
      expect(f.mock.calls.some((c) => String(c[0]).includes('/hris/calendar?dari=2026-11-01&sampai=2026-11-30'))).toBe(true),
    );
    expect(f.mock.calls.some((c) => String(c[0]).includes('sampai=2026-11-31'))).toBe(false);
    expect(screen.queryByText(/Kalender libur belum bisa dimuat/)).toBeNull();
  });

  it('menampilkan pemberitahuan saat kalender gagal dimuat dan form tetap bisa dipakai', async () => {
    tampil(() => new Response(JSON.stringify({ error: { code: 'VALIDATION', message: 'x' } }), { status: 422 }));
    fireEvent.change(await screen.findByLabelText('Tanggal'), { target: { value: '2026-11-10' } });
    expect(
      await screen.findByText('Kalender libur belum bisa dimuat. Bila tanggal ini tanggal merah, pengajuan bisa ditolak.'),
    ).toBeTruthy();
    expect((screen.getByLabelText('Mulai') as HTMLInputElement).disabled).toBe(false);
  });
});
