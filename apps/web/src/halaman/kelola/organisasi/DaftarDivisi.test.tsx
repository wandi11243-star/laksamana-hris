import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DaftarDivisi } from './DaftarDivisi';
import { PenyediaAuth } from '../../../lib/auth';
const divisi = {
  id: 3,
  kode: 'DAPUR',
  nama: 'Dapur',
  jenis: 'shift',
  urutan: 10,
  aktif: true,
  anggota: 2,
  kepala: [{ user_id: 'u1', nama: 'Andi' }, { user_id: 'u2', nama: 'Mella Chairunnissa' }],
  berubah: 4,
};
function json(data: unknown) {
  return new Response(JSON.stringify({ data }), { status: 200 });
}
function renderPanel(pilih = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <DaftarDivisi terpilih={null} pilih={pilih} berubah={vi.fn()} />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
  return { pilih, view, qc };
}
function mock(scope = 'semua') {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/hris/me/today')) return json({ lingkup: scope, perhatian: [] });
    if (String(url).includes('/hris/kelola/divisi') && init?.method === 'POST') return json(divisi);
    if (String(url).includes('/hris/kelola/divisi')) return json([divisi]);
    return new Response('{}', { status: 500 });
  }) as never;
}
describe('DaftarDivisi', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  it('fokus memanggil pilih dengan id, klik ulang membatalkan fokus', async () => {
    mock();
    const { pilih, view, qc } = renderPanel();
    const row = (await screen.findByText('Dapur')).closest('button')!;
    fireEvent.click(row);
    expect(pilih).toHaveBeenLastCalledWith(3);
    view.rerender(
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <DaftarDivisi terpilih={3} pilih={pilih} berubah={vi.fn()} />
        </PenyediaAuth>
      </QueryClientProvider>,
    );
    fireEvent.click((await screen.findByText('Dapur')).closest('button')!);
    expect(pilih).toHaveBeenLastCalledWith(null);
  });
  it('menampilkan inisial divisi dan ringkasan beberapa kepala', async () => {
    mock();
    renderPanel();
    await screen.findByText('Dapur');
    expect(screen.getByText('DA')).toBeInTheDocument();
    expect(screen.getByText('Andi +1')).toBeInTheDocument();
  });
  it('menambah divisi dengan nama dan jenis', async () => {
    mock();
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah divisi' }));
    fireEvent.change(await screen.findByLabelText('Nama'), { target: { value: 'Bar' } });
    fireEvent.change(screen.getByLabelText('Jenis'), { target: { value: 'shift' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan divisi' }));
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/hris/kelola/divisi'),
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('Bar') }),
      ),
    );
  });
  it('kepala divisi hanya baca tanpa tombol tulis', async () => {
    mock('divisi');
    renderPanel();
    await screen.findByText('Dapur');
    expect(screen.queryByRole('button', { name: 'Tambah divisi' })).toBeNull();
  });
});
