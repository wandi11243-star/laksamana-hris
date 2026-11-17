import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { TabKontrak } from './TabKontrak';

// #416: "Gaji pokok baru" when a probation employee gets a PKWT/PKWTT contract.

const probation = {
  id: 'k1', sumber: 'kontrak', jenis: 'PROBATION', mulai: '2026-08-01', akhir: '2026-10-31', sisa_hari: 5, status: 'AKTIF',
  keputusan: null, diputus_at: null, berkas: null, dibatalkan_at: null, catatan: null,
};
const meta = { aktif_id: 'k1', pkwt_total_hari: 0, pkwt_mendekati_batas: false, pkwt_lewat_batas: false };

function json(data: unknown, status = 200, extra?: unknown): Response {
  return new Response(JSON.stringify(extra ? { data, meta: extra } : { data }), { status });
}

function pasang(opsi: { post?: () => Response } = {}) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const m = init?.method ?? 'GET';
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.includes('/hris/payroll/struktur')) return json({ pokok: 3_000_000, tunjangan: [] });
    if (u.includes('/karyawan/u1/kontrak')) {
      return m === 'POST' ? (opsi.post?.() ?? json({ ...probation, id: 'k2', jenis: 'PKWT', gaji_baru: null }, 201))
        : json([probation], 200, meta);
    }
    return json([]);
  }) as never;
}

function tampil(statusKerja: string, daftar: unknown[] = [probation]) {
  pasang();
  if (daftar !== undefined) {
    const asli = global.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>;
    global.fetch = vi.fn(async (u: string, i?: RequestInit) => {
      if (String(u).includes('/karyawan/u1/kontrak') && (i?.method ?? 'GET') === 'GET') return json(daftar, 200, meta);
      return asli(u, i);
    }) as never;
  }
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth>
      <TabKontrak userId="u1" nama="Kru A" statusKerja={statusKerja} mulaiKeluar={() => undefined} />
    </PenyediaAuth></QueryClientProvider></MemoryRouter>,
  );
}

function kirimPost() {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1]?.method ?? 'GET') === 'POST' && String(c[0]).includes('/karyawan/u1/kontrak'),
  );
}

async function bukaForm(jenis: string, mulai = '2026-11-15') {
  fireEvent.click(await screen.findByRole('button', { name: 'Tambah kontrak' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.change(within(dialog).getByLabelText('Jenis kontrak'), { target: { value: jenis } });
  fireEvent.change(within(dialog).getByLabelText('Mulai'), { target: { value: mulai } });
  if (jenis === 'PKWT') fireEvent.change(within(dialog).getByLabelText('Akhir'), { target: { value: '2027-11-14' } });
  return dialog;
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Gaji pokok baru saat kontrak sesudah probation', () => {
  it('muncul hanya untuk probation menuju PKWT atau PKWTT, terisi gaji saat ini', async () => {
    tampil('PROBATION');
    const dialog = await bukaForm('PKWT');
    const isian = await within(dialog).findByLabelText('Gaji pokok baru') as HTMLInputElement;
    await waitFor(() => expect(isian.value).toBe('3.000.000'));
    expect(within(dialog).getByText('Berlaku mulai 15 November 2026')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Jenis kontrak'), { target: { value: 'PKWTT' } });
    expect(within(dialog).getByLabelText('Gaji pokok baru')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Jenis kontrak'), { target: { value: 'MAGANG' } });
    expect(within(dialog).queryByLabelText('Gaji pokok baru')).toBeNull();
  });

  it('tidak muncul bila karyawan bukan probation', async () => {
    tampil('KONTRAK', [{ ...probation, jenis: 'PKWT' }]);
    const dialog = await bukaForm('PKWT');
    expect(within(dialog).queryByLabelText('Gaji pokok baru')).toBeNull();
  });

  it('mengirim gaji_baru dan pratinjau bulan transisi saat nilai diubah', async () => {
    tampil('PROBATION');
    const dialog = await bukaForm('PKWT');
    const isian = await within(dialog).findByLabelText('Gaji pokok baru') as HTMLInputElement;
    await waitFor(() => expect(isian.value).toBe('3.000.000'));
    fireEvent.change(isian, { target: { value: '3500000' } });
    expect(isian.value).toBe('3.500.000');
    expect(within(dialog).getByText('Bulan November 2026: dibagi per hari kerja antara Rp3.000.000 dan Rp3.500.000.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    await waitFor(() => expect(kirimPost()).toHaveLength(1));
    expect(JSON.parse(String(kirimPost()[0]?.[1]?.body))).toMatchObject({ jenis: 'PKWT', gaji_baru: 3_500_000 });
  });

  it('tidak mengirim gaji_baru bila nilai sama dengan gaji saat ini', async () => {
    tampil('PROBATION');
    const dialog = await bukaForm('PKWT');
    const isian = await within(dialog).findByLabelText('Gaji pokok baru') as HTMLInputElement;
    await waitFor(() => expect(isian.value).toBe('3.000.000'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    await waitFor(() => expect(kirimPost()).toHaveLength(1));
    expect(JSON.parse(String(kirimPost()[0]?.[1]?.body))).not.toHaveProperty('gaji_baru');
  });

  it('menampilkan konfirmasi gaji baru dari respons', async () => {
    tampil('PROBATION');
    const asli = global.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>;
    global.fetch = vi.fn(async (u: string, i?: RequestInit) => (i?.method === 'POST' && String(u).includes('/kontrak')
      ? json({ ...probation, id: 'k2', jenis: 'PKWT', gaji_baru: { pokok: 3_500_000, berlaku_tanggal: '2026-11-15' } }, 201)
      : asli(u, i))) as never;
    const dialog = await bukaForm('PKWT');
    const isian = await within(dialog).findByLabelText('Gaji pokok baru') as HTMLInputElement;
    await waitFor(() => expect(isian.value).toBe('3.000.000'));
    fireEvent.change(isian, { target: { value: '3500000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    expect(await screen.findByText(/Gaji baru Rp3\.500\.000 berlaku mulai 15 November 2026/)).toBeTruthy();
  });

  it('menampilkan pesan 422 dari server', async () => {
    tampil('PROBATION');
    const asli = global.fetch as unknown as (u: string, i?: RequestInit) => Promise<Response>;
    global.fetch = vi.fn(async (u: string, i?: RequestInit) => (i?.method === 'POST' && String(u).includes('/kontrak')
      ? new Response(JSON.stringify({ error: { code: 'validation_failed', message: 'Gaji baru hanya untuk karyawan yang lulus probation.' } }), { status: 422 })
      : asli(u, i))) as never;
    const dialog = await bukaForm('PKWT');
    const isian = await within(dialog).findByLabelText('Gaji pokok baru') as HTMLInputElement;
    await waitFor(() => expect(isian.value).toBe('3.000.000'));
    fireEvent.change(isian, { target: { value: '3500000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(within(dialog).getByRole('alert').textContent).toContain('Gaji baru hanya untuk karyawan yang lulus probation.');
  });
});
