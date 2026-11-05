import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollStruktur } from './PayrollStruktur';
import { PenyediaAuth } from '../../lib/auth';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

function tampil() {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'PUT') return json({ pokok: 3200000, tunjangan: [], ptkp: 'TK/0' });
    if (u.includes('/hris/payroll/struktur')) return json({ pokok: 3000000, tunjangan: [{ nama: 'Jabatan', nominal: 500000 }], bank_nama: 'BRI', bank_no: '99', npwp: '', ptkp: 'K/3', probation: true });
    if (u.includes('/hris/payroll/pengaturan')) return json({ versi: 1, pembulatan: 'ratusan', pajakAktif: true, bpjsAktif: true });
    return json(null);
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PayrollStruktur />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

function muatU9() {
  fireEvent.change(screen.getByLabelText(/id karyawan/i), { target: { value: 'u9' } });
  fireEvent.click(screen.getByRole('button', { name: /muat/i }));
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PayrollStruktur', () => {
  it('menjadwalkan perubahan gaji mulai bulan tertentu', async () => {
    const f = tampil();
    muatU9();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue(3000000));
    fireEvent.change(screen.getByLabelText(/berlaku mulai/i), { target: { value: '2027-01' } });
    fireEvent.change(screen.getByLabelText(/gaji pokok baru/i), { target: { value: '4000000' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan gaji/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/mulai 2027-01/);
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(String(post[0])).toContain('/struktur/u9/perubahan');
    expect(JSON.parse(String(post[1]?.body))).toMatchObject({ berlaku_bulan: '2027-01', pokok: 4000000 });
  });

  it('mulai kosong dengan matriks pajak dan BPJS aktif', async () => {
    tampil();
    expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue(0);
    expect(await screen.findByRole('checkbox', { name: 'Jabatan kena pajak' })).toBeChecked();
  });

  it('memuat dari server dan kategori TER mengikuti PTKP', async () => {
    tampil();
    muatU9();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue(3000000));
    expect(screen.getByLabelText(/tunjangan jabatan/i)).toHaveValue(500000);
    expect(screen.getByText(/Kategori TER mengikuti PTKP: C/)).toBeTruthy();
  });

  it('menyimpan lewat PUT dengan tunjangan rinci dan probation', async () => {
    const f = tampil();
    muatU9();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue(3000000));
    fireEvent.change(screen.getByLabelText(/gaji pokok \(rp\)/i), { target: { value: '3200000' } });
    fireEvent.click(screen.getAllByRole('button', { name: /simpan struktur/i })[0]!);
    expect(await screen.findByRole('status')).toHaveTextContent(/tersimpan/i);
    const put = f.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    expect(String(put[0])).toContain('/hris/payroll/struktur/u9');
    const body = JSON.parse(String(put[1]?.body));
    expect(body.pokok).toBe(3200000);
    expect(body.probation).toBe(true);
    expect(body.tunjangan).toHaveLength(4);
  });

  it('menolak nominal negatif tanpa mengirim', async () => {
    const f = tampil();
    muatU9();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue(3000000));
    fireEvent.change(screen.getByLabelText(/tunjangan transport/i), { target: { value: '-500' } });
    fireEvent.click(screen.getAllByRole('button', { name: /simpan struktur/i })[0]!);
    expect(await screen.findByRole('alert')).toHaveTextContent(/negatif/i);
    expect(f.mock.calls.some(([, i]) => i?.method === 'PUT')).toBe(false);
  });
});
