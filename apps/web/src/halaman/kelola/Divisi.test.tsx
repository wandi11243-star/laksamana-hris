import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Divisi } from './Divisi';
import { PenyediaAuth } from '../../lib/auth';

// ADR-0012 issue #26: move-everyone reports the count, and deleting a
// non-empty division surfaces the 409 message instead of failing silently.
const dapur = {
  id: 3, kode: 'DAPUR', nama: 'Dapur', jenis: 'shift', urutan: 10, aktif: true,
  anggota: 2, kepala: [{ user_id: 'u1', nama: 'Andi' }], berubah: 4,
};
const kasir = {
  id: 4, kode: 'KASIR', nama: 'Kasir', jenis: 'shift', urutan: 20, aktif: true,
  anggota: 0, kepala: [], berubah: 1,
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

function pasangMock(hapus?: Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.includes('/hris/kelola/divisi/3/pindahkan')) return json({ dipindah: 2 });
    if (u.includes('/hris/kelola/divisi/3') && init?.method === 'DELETE') {
      return hapus ?? json({ dihapus: true });
    }
    if (u.includes('/hris/kelola/divisi')) return json([dapur, kasir]);
    if (u.includes('/hris/kelola/karyawan')) return json([]);
    return galat('unknown', 'unknown', 500);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/divisi']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Divisi />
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

describe('Divisi', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('pindahkan semua melaporkan jumlah yang pindah', async () => {
    pasangMock();
    tampil();
    const pindah = await screen.findAllByRole('button', { name: 'Pindahkan' });
    fireEvent.click(pindah[0]!);
    fireEvent.change(await screen.findByLabelText('Divisi tujuan'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan semua' }));
    await waitFor(() => expect(panggil('POST', '/pindahkan')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST', '/pindahkan')[0]?.[1]?.body ?? '{}'));
    expect(badan.ke).toBe('4');
    expect(await screen.findByText('2 anggota dipindah. Divisi ini bisa dihapus bila sudah kosong dan tanpa kepala.')).toBeTruthy();
  });

  it('hapus divisi berisi menampilkan pesan 409', async () => {
    pasangMock(galat('divisi_berisi', 'Divisi masih punya anggota. Pindahkan semua anggota dulu.', 409));
    tampil();
    const hapus = await screen.findAllByRole('button', { name: 'Hapus' });
    fireEvent.click(hapus[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Yakin hapus?' }));
    expect(await screen.findByText('Divisi masih punya anggota. Pindahkan semua anggota dulu.')).toBeTruthy();
  });

  it('kepala divisi hanya baca tanpa tombol tulis', async () => {
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({ lingkup: 'divisi', perhatian: [] });
      if (u.includes('/hris/kelola/divisi')) return json([dapur, kasir]);
      return galat('unknown', 'unknown', 500);
    }) as never;
    tampil();
    await waitFor(() => expect(screen.getByText('Dapur')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Tambah divisi' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ubah' })).toBeNull();
  });
});
