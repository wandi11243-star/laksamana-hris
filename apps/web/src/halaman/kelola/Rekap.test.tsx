import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import type { RekapAbsensi } from '@laksamana/api';
import { PenyediaAuth } from '../../lib/auth';
import { Rekap } from './Rekap';

// ESM namespaces cannot be spied on; wrap the real module instead.
vi.mock('xlsx', async (impor) => {
  const asli = await impor<typeof import('xlsx')>();
  return { ...asli, writeFile: vi.fn(), utils: { ...asli.utils, book_append_sheet: vi.fn(asli.utils.book_append_sheet) } };
});

const payload: RekapAbsensi = {
  bulan: '2026-10', terkunci: false, dikunci_oleh: null, dikunci_at: null,
  tanggal: ['2026-10-01', '2026-10-02'],
  baris: [
    { user_id: 'u1', nama: 'Ayu', divisi_id: '1', divisi: 'Dapur', jabatan: 'Koki', hari: { '2026-10-01': { status: 'HADIR', shift: 'Pagi', masuk: '07:00', pulang: '16:00', telat_menit: 0 } }, total: { hadir: 1, telat: 0, tidak_lengkap: 0, alfa: 1, cuti: 0, ph: 0, izin: 0, izin_dibayar: 0, izin_tak_dibayar: 0, luar_masa: 0, libur: 0, belum_dijadwalkan: 0, akan_datang: 0, telat_menit: 0 } },
    { user_id: 'u2', nama: 'Bima', divisi_id: '2', divisi: 'Bar', jabatan: 'Pelayan', hari: {}, total: { hadir: 2, telat: 1, tidak_lengkap: 0, alfa: 0, cuti: 0, ph: 0, izin: 1, izin_dibayar: 0, izin_tak_dibayar: 1, luar_masa: 0, libur: 0, belum_dijadwalkan: 1, akan_datang: 0, telat_menit: 15 } },
  ],
};

function mount(lingkup = 'semua') {
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/hris/me/today')) return new Response(JSON.stringify({ data: { lingkup } }));
    if (url.includes('/hris/kelola/divisi')) return new Response(JSON.stringify({ data: [{ id: 1, nama: 'Dapur' }, { id: 2, nama: 'Bar' }] }));
    if (url.includes('/hris/kelola/rekap')) {
      // Divisi and name filters are applied by the server.
      const q = new URL(url, 'http://x').searchParams;
      const divisi = q.get('divisi_id');
      const cari = (q.get('q') ?? '').toLowerCase();
      const baris = payload.baris.filter((b) => (!divisi || b.divisi_id === divisi) && b.nama.toLowerCase().includes(cari));
      return new Response(JSON.stringify({ data: { ...payload, baris } }));
    }
    if (url.includes('/hris/kelola/periode/')) return new Response(JSON.stringify({ data: payload }));
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Unknown' } }), { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><Rekap /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

beforeEach(() => {
  // The screen opens on the current month; the fixtures are October 2026.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T10:00:00+07:00') });
});

afterEach(() => {
  vi.useRealTimers(); cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Rekap absensi', () => {
  it('renders server totals and a text label for ALFA', async () => {
    mount();
    expect(await screen.findByText('Ayu')).toBeTruthy();
    expect(screen.getByText('ALFA', { selector: 'p' })).toBeTruthy();
    expect(screen.getByText('3', { selector: 'p.text-2xl' })).toBeTruthy();
    expect(screen.getByText('Ayu')).toBeTruthy();
  });

  it('filters rows and summary by Divisi and name', async () => {
    mount();
    await screen.findByText('Bima');
    fireEvent.click(screen.getByRole('button', { name: /Semua Divisi.*Divisi/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Bar' }));
    // The refetch shows a loading state first, so wait for both conditions.
    await waitFor(() => {
      expect(screen.getByText('Bima')).toBeTruthy();
      expect(screen.queryByText('Ayu')).toBeNull();
    });
    const cari = screen.getByPlaceholderText('Nama, divisi, atau jabatan');
    fireEvent.change(cari, { target: { value: 'xyz' } });
    expect(await screen.findByText('Tidak ada nama yang cocok. Hapus atau ubah kata pencarian.')).toBeTruthy();
  });

  it('shows period lock only for HR and posts after confirmation', async () => {
    mount('semua');
    fireEvent.click(await screen.findByRole('button', { name: 'Kunci periode' }));
    expect(await screen.findByRole('dialog', { name: 'Kunci periode 2026-10' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ya, kunci periode' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some((c) => String(c[0]).includes('/hris/kelola/periode/2026-10/kunci'))).toBe(true));
    cleanup();
    mount('divisi');
    await screen.findByText('Ayu');
    expect(screen.queryByRole('button', { name: 'Kunci periode' })).toBeNull();
  });

  it('exports three sheets with filtered row counts', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    const writeFile = vi.mocked(XLSX.writeFile);
    addSheet.mockClear();
    writeFile.mockClear();
    mount();
    await screen.findByText('Ayu');
    fireEvent.change(screen.getByPlaceholderText('Nama, divisi, atau jabatan'), { target: { value: 'Ayu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    expect(addSheet.mock.calls.map((c) => c[2])).toEqual(['Ringkasan', 'Harian', 'Keterangan']);
    expect((addSheet.mock.calls[0]?.[1] as XLSX.WorkSheet)['!ref']).toBe('A1:N2');
    expect((addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet)['!ref']).toBe('A1:E2');
    expect(writeFile).toHaveBeenCalledWith(expect.anything(), 'rekap-absensi-2026-10.xlsx');
  });

  it('mengekspor isi sel ringkasan dan harian, bukan hanya nama sheet', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    addSheet.mockClear();
    mount();
    await screen.findByText('Ayu');
    fireEvent.change(screen.getByPlaceholderText('Nama, divisi, atau jabatan'), { target: { value: 'Ayu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    const ringkasan = XLSX.utils.sheet_to_json(addSheet.mock.calls[0]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(ringkasan).toContainEqual(expect.objectContaining({ nama: 'Ayu', hadir: 1, alfa: 1 }));
    const harian = XLSX.utils.sheet_to_json(addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(harian).toContainEqual(expect.objectContaining({ nama: 'Ayu', '2026-10-01': 'H', '2026-10-02': '·' }));
  });
});
