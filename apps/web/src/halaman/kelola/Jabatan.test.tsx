import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Jabatan } from './Jabatan';
import { PenyediaAuth } from '../../lib/auth';

// ADR-0012 issue #26: adding a position posts nama + level, and deleting a
// position in use surfaces the 409 message.
const level = { id: 1, nama: 'Pelaksana', urutan: 1, aktif: true, berubah: 1 };
const koki = {
  id: 7, nama: 'Koki', level_id: 1, level: 'Pelaksana', level_urutan: 1,
  divisi_id: null, urutan: 10, aktif: true, dipakai: 2, berubah: 3,
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

function pasangMock(hapusJabatan?: Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.includes('/hris/kelola/jabatan/7') && init?.method === 'DELETE') {
      return hapusJabatan ?? json({ dihapus: true });
    }
    if (u.includes('/hris/kelola/jabatan')) return json({ level: [level], jabatan: [koki] });
    if (u.includes('/hris/kelola/divisi')) return json([]);
    return galat('unknown', 'unknown', 500);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/jabatan']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Jabatan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function panggil(method: string, akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1] as RequestInit | undefined)?.method === method && String(c[0]).includes(akhir),
  );
}

describe('Jabatan', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tambah jabatan mengirim nama dan level', async () => {
    pasangMock();
    tampil();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Tambah jabatan' }))[0]!);
    fireEvent.change(await screen.findByLabelText('Nama'), { target: { value: 'Asisten Koki' } });
    fireEvent.change(screen.getByLabelText('Level'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan jabatan' }));
    await waitFor(() => expect(panggil('POST', '/hris/kelola/jabatan')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST', '/hris/kelola/jabatan')[0]?.[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ nama: 'Asisten Koki', level_id: '1' });
    expect(await screen.findByText('Jabatan tersimpan.')).toBeTruthy();
  });

  it('hapus jabatan yang dipakai menampilkan pesan 409', async () => {
    pasangMock(galat('jabatan_dipakai', 'Jabatan masih dipakai karyawan.', 409));
    tampil();
    await waitFor(() => expect(screen.getByText('Koki')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yakin hapus?' }));
    expect(await screen.findByText('Jabatan masih dipakai karyawan.')).toBeTruthy();
  });

  it('jabatan dikelompokkan di bawah levelnya', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByRole('region', { name: 'Level Pelaksana' })).toBeTruthy();
    expect(await screen.findByText('Koki')).toBeTruthy();
  });
});
