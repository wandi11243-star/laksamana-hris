import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollLembur } from './PayrollLembur';
import { PenyediaAuth } from '../../lib/auth';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

const LEMBUR = { id: 'l1', nama: 'Kru Satu', user_id: 'u1', tanggal: '2026-11-05', mulai: '18:00', selesai: '20:00', jam: 2, nominal: 20000, alasan: 'Event', status: 'MENUNGGU_KEPALA', bulan_run: '2026-11' };

function tampil(lingkup: string) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST') return json({ ...LEMBUR, status: 'DITOLAK' });
    if (u.includes('/hris/lembur')) return json([LEMBUR]);
    if (u.includes('/payroll/pengaturan')) return json({ versi: 1, tarifLemburJam: 10000, maksLemburJamHari: 4, jabatanEligible: [] });
    if (u.includes('/kelola/jabatan')) return json({ level: [], jabatan: [{ id: 'j', nama: 'Barista' }] });
    if (u.includes('/hris/calendar')) return json([]);
    return json({ lingkup, bolehKelola: true, perhatian: [] });
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PayrollLembur />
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

describe('PayrollLembur', () => {
  it('antrean datang dari server, dengan nama dan nominal', async () => {
    tampil('semua');
    expect(await screen.findByText('Kru Satu')).toBeTruthy();
    expect(screen.getByText('2 jam = Rp20.000')).toBeTruthy();
  });

  it('menolak wajib mengisi alasan dan mengirimnya sebagai nota', async () => {
    const f = tampil('semua');
    fireEvent.click(await screen.findByRole('button', { name: /^tolak$/i }));
    const kirim = (await screen.findAllByRole('button', { name: /^tolak$/i })).at(-1)!;
    expect(kirim).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/alasan untuk kru/i), { target: { value: 'Jadwal batal' } });
    await waitFor(() => expect(kirim).toBeEnabled());
    fireEvent.click(kirim);
    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(String(post[0])).toContain('/hris/lembur/l1/kepala');
    expect(JSON.parse(String(post[1]?.body))).toEqual({ status: 'DITOLAK', nota: 'Jadwal batal' });
  });

  it('pengajuan dengan dispensasi menampilkan lencana, tanpa dispensasi tidak', async () => {
    const f = tampil('semua');
    await screen.findByText('Kru Satu');
    expect(screen.queryByText('Dispensasi tanggal merah')).toBeNull();
    cleanup();
    f.mockClear();
    global.fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/hris/lembur')) return json([{ ...LEMBUR, dispensasi: true }]);
      if (String(url).includes('/payroll/pengaturan')) return json({ versi: 1, tarifLemburJam: 10000, maksLemburJamHari: 4, jabatanEligible: [] });
      return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><PayrollLembur /></PenyediaAuth></QueryClientProvider></MemoryRouter>,
    );
    expect(await screen.findByText('Dispensasi tanggal merah')).toBeTruthy();
  });

  it('Kepala Divisi tidak melihat setelan jabatan dan tidak meminta pengaturan penuh', async () => {
    const f = tampil('divisi');
    await screen.findByText('Kru Satu');
    await waitFor(() => expect(screen.queryByLabelText('Jabatan boleh lembur')).toBeNull());
    expect(f.mock.calls.some(([u]) => /payroll\/pengaturan$/.test(String(u)))).toBe(false);
  });
});
