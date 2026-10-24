import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TanggaJabatan } from './TanggaJabatan';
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
  dipakai: 2,
  berubah: 3,
};
function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200 });
}
function show() {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (String(url).includes('/hris/kelola/jabatan') && init?.method === 'POST') return json(job);
    if (String(url).includes('/hris/kelola/jabatan')) return json({ level: [level], jabatan: [job] });
    if (String(url).includes('/hris/kelola/divisi')) return json([]);
    return new Response('{}', { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <TanggaJabatan terpilih={null} pilih={vi.fn()} berubah={vi.fn()} />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}
describe('TanggaJabatan', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  it('tambah jabatan mengirim nama dan level', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah jabatan' }));
    fireEvent.change(await screen.findByLabelText('Nama'), { target: { value: 'Asisten Koki' } });
    fireEvent.change(screen.getByLabelText('Level'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan jabatan' }));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/hris/kelola/jabatan'),
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('"level_id":"1"') }),
      ),
    );
  });
  it('jabatan dikelompokkan di bawah levelnya', async () => {
    show();
    expect(await screen.findByRole('region', { name: 'Level Pelaksana' })).toBeTruthy();
    expect(await screen.findByText(/Koki · 2/)).toBeTruthy();
  });
});
