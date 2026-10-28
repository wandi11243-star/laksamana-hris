import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { PenyediaAuth } from '../../lib/auth';
import { Saldo } from './Saldo';

// ESM namespaces cannot be spied on; wrap the real module instead.
vi.mock('xlsx', async (impor) => {
  const asli = await impor<typeof import('xlsx')>();
  return { ...asli, writeFile: vi.fn(), utils: { ...asli.utils, book_append_sheet: vi.fn(asli.utils.book_append_sheet) } };
});

const daftar = [
  {
    user_id: 'u-ayu',
    nama: 'Ayu',
    PH: { saldo: 2, hangus_dekat: [{ id: 'h1', sisa: 1, kedaluwarsa: '2026-11-05', tanggal: '2026-08-05' }] },
    CUTI: { saldo: 8, jatah_tahunan: 12 },
  },
  {
    user_id: 'u-bima',
    nama: 'Bima',
    PH: { saldo: 0, hangus_dekat: [] },
    CUTI: { saldo: 5, jatah_tahunan: 12 },
  },
];

function mount() {
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/hris/pengguna')) {
      return new Response(JSON.stringify({ data: { pengguna: [{ id: 'u-ayu', nama: 'Ayu', divisi: 'Dapur' }, { id: 'u-bima', nama: 'Bima', divisi: 'Bar' }] } }));
    }
    if (url.includes('/hris/balances/mutations')) {
      return new Response(
        JSON.stringify({
          data: {
            user_id: 'u-ayu',
            nama: 'Ayu',
            mutasi: [
              { id: 'm1', tanggal: '2026-10-01', jenis: 'PH', delta: 1, sumber: 'JADWAL_LAMA x', catatan: '', kedaluwarsa: '2026-11-05' },
              { id: 'm2', tanggal: '2026-10-02', jenis: 'CUTI', delta: -1, sumber: 'PENGAJUAN y', catatan: 'acara', kedaluwarsa: null },
            ],
          },
        }),
      );
    }
    if (url.includes('/hris/balances?user=')) {
      const id = new URL(url, 'http://x').searchParams.get('user');
      const row = daftar.find((d) => d.user_id === id);
      return new Response(JSON.stringify({ data: row ? [row] : [] }));
    }
    if (url.includes('/hris/balances')) return new Response(JSON.stringify({ data: daftar }));
    if (url.includes('/hris/balances/adjust')) return new Response(JSON.stringify({ data: daftar[0] }));
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Unknown' } }), { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><Saldo /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Saldo kelola', () => {
  it('membuka riwayat tanpa crash dan menampilkan kedaluwarsa', async () => {
    mount();
    expect((await screen.findAllByText('Ayu')).length).toBeGreaterThan(0);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    expect((await screen.findAllByText(/hangus 2026-11-05/)).length).toBeGreaterThan(0);
  });

  it('menolak delta di luar ±365 sebelum POST', async () => {
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    const delta = await screen.findByLabelText(/Delta/i);
    fireEvent.change(delta, { target: { value: '400' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(calls.some((u) => u.includes('/hris/balances/adjust'))).toBe(false);
  });

  it('mengekspor tiga sheet sesuai filter aktif', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    const writeFile = vi.mocked(XLSX.writeFile);
    addSheet.mockClear();
    writeFile.mockClear();
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    expect(addSheet).toHaveBeenCalledTimes(3);
    expect(addSheet.mock.calls.map((c) => c[2])).toEqual(['Ringkasan', 'Riwayat', 'Keterangan']);
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
  });

  it('mengekspor isi sel ringkasan dan riwayat, bukan hanya nama sheet', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    addSheet.mockClear();
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    expect((await screen.findAllByText(/JADWAL_LAMA/)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    const ringkasan = XLSX.utils.sheet_to_json(addSheet.mock.calls[0]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(ringkasan).toContainEqual(expect.objectContaining({ user_id: 'u-ayu', ph_saldo: 2 }));
    const riwayat = XLSX.utils.sheet_to_json(addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(riwayat).toContainEqual(expect.objectContaining({ tanggal: '2026-10-01', delta: 1 }));
  });

  it('tutup membuang draf: buka ulang dengan formulir bersih', async () => {
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    let dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });

    // Invalid submit leaves a dialog-local error...
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await within(dialog as HTMLElement).findByRole('alert')).toBeTruthy();
    // ...typed values and the error are dropped on close...
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/delta/i), { target: { value: '5' } });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/catatan/i), { target: { value: 'draf lama' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /^batal$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sesuaikan saldo' })).toBeNull());

    // ...so reopening starts from a clean form.
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    expect((within(dialog as HTMLElement).getByLabelText(/delta/i) as HTMLInputElement).value).toBe('');
    expect((within(dialog as HTMLElement).getByLabelText(/catatan/i) as HTMLInputElement).value).toBe('');
    expect(within(dialog as HTMLElement).queryByRole('alert')).toBeNull();
  });
});
