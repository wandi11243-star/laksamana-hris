import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DetailDivisi } from './DetailDivisi';
import { PenyediaAuth } from '../../../lib/auth';
const d = {
  id: 3,
  kode: 'DAPUR',
  nama: 'Dapur',
  jenis: 'shift',
  urutan: 10,
  aktif: true,
  anggota: 2,
  kepala: [{ user_id: 'u1', nama: 'Andi' }],
  berubah: 4,
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data }), { status });
}
function fail(code: string, message: string) {
  return new Response(JSON.stringify({ error: { code, message } }), { status: 409 });
}
function show(deleteResponse?: Response, empty = false) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.includes('/pindahkan')) return json({ dipindah: 2 });
    if (u.includes('/divisi/3') && init?.method === 'DELETE') return deleteResponse ?? json({ dihapus: true });
    if (u.includes('/hris/kelola/karyawan')) return json([]);
    if (u.includes('/hris/kelola/divisi'))
      return json(
        empty
          ? [
              { ...d, anggota: 0, kepala: [] },
              { ...d, id: 4, nama: 'Kasir' },
            ]
          : [d, { ...d, id: 4, nama: 'Kasir' }],
      );
    return fail('unknown', 'unknown');
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <DetailDivisi divisiId={3} tutup={vi.fn()} berubah={vi.fn()} pilihOrang={vi.fn()} />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}
describe('DetailDivisi', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  it('pindahkan semua melaporkan jumlah yang pindah', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Pindahkan anggota' }));
    fireEvent.change(await screen.findByLabelText('Divisi tujuan'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan semua' }));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/pindahkan'),
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('"ke":"4"') }),
      ),
    );
    expect(await screen.findByText(/2 anggota dipindah/)).toBeTruthy();
  });
  it('hapus divisi berisi menampilkan pesan 409', async () => {
    show(fail('divisi_berisi', 'Divisi masih punya anggota. Pindahkan semua anggota dulu.'), true);
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus divisi' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yakin hapus?' }));
    expect(await screen.findByText('Divisi masih punya anggota. Pindahkan semua anggota dulu.')).toBeTruthy();
  });
  it('menyimpan ringkasan dan tentang divisi untuk website karir', async () => {
    show();
    expect(await screen.findByText(/tampil di website karir tanpa keterangan/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Isi untuk website karir' }));
    fireEvent.change(await screen.findByLabelText('Ringkasan untuk website karir'), {
      target: { value: 'Tempat kopi dan makanan dibuat.' },
    });
    fireEvent.change(screen.getByLabelText('Tentang divisi'), {
      target: { value: '- Kerja bergantian\n- Belajar dari bar manager' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan teks website' }));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/hris/kelola/divisi/3'),
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('"karir_ringkas":"Tempat kopi dan makanan dibuat."'),
        }),
      ),
    );
  });
  it('menanyakan sebelum membuang teks website yang belum disimpan', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Isi untuk website karir' }));
    fireEvent.change(await screen.findByLabelText('Ringkasan untuk website karir'), {
      target: { value: 'Draf' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(await screen.findByRole('alertdialog', { name: 'Buang perubahan?' })).toBeTruthy();
  });
});
