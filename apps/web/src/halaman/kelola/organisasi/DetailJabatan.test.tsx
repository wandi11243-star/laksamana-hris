import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DetailJabatan } from './DetailJabatan';
import { PenyediaAuth } from '../../../lib/auth';
const level = { id: 1, nama: 'Pelaksana', urutan: 1, aktif: true, berubah: 1 };
const job = {
  id: 7,
  nama: 'Koki',
  level_id: 1,
  level: 'Pelaksana',
  level_urutan: 1,
  divisi_id: null,
  urutan: 10,
  aktif: true,
  dipakai: 0,
  berubah: 3,
};
function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200 });
}
describe('DetailJabatan', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  it('hapus jabatan yang dipakai menampilkan pesan 409', async () => {
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
      if (String(url).includes('/jabatan/7') && init?.method === 'DELETE')
        return new Response(
          JSON.stringify({ error: { code: 'jabatan_dipakai', message: 'Jabatan masih dipakai karyawan.' } }),
          { status: 409 },
        );
      if (String(url).includes('/hris/kelola/jabatan')) return json({ level: [level], jabatan: [job] });
      if (String(url).includes('/hris/kelola/divisi')) return json([]);
      return new Response('{}', { status: 500 });
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <DetailJabatan jabatanId={7} tutup={vi.fn()} berubah={vi.fn()} />
        </PenyediaAuth>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus jabatan' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yakin hapus?' }));
    expect(await screen.findByText('Jabatan masih dipakai karyawan.')).toBeTruthy();
  });
});
