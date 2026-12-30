import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TombolHapusKaryawan } from './HapusKaryawan';
import { PenyediaAuth } from '../../../lib/auth';

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

function pasang(adminModules: string[], tolak?: string) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/me')) return json({ adminModules });
    if (init?.method === 'DELETE') {
      return tolak
        ? new Response(JSON.stringify({ error: { code: 'akun_gagal_dihapus', message: tolak } }), { status: 409 })
        : json({ dihapus: true });
    }
    return json([]);
  }) as never;
}

function tampil(aktif = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/karyawan/u1']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/kelola/karyawan/u1" element={<TombolHapusKaryawan karyawan={{ user_id: 'u1', nama: 'Andi', aktif }} />} />
            <Route path="/kelola/karyawan" element={<p>Daftar karyawan</p>} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const ketikNama = async (nama: string) =>
  fireEvent.change(await screen.findByLabelText(/Ketik nama karyawan/), { target: { value: nama } });

const dipanggilHapus = () => vi.mocked(global.fetch).mock.calls.filter(([, i]) => i?.method === 'DELETE');

afterEach(cleanup);

describe('Hapus karyawan nonaktif', () => {
  it('admin HRIS menghapus setelah konfirmasi lalu kembali ke daftar', async () => {
    pasang(['hris']);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus karyawan' }));
    expect(dipanggilHapus()).toHaveLength(0);
    await ketikNama(' andi ');
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus permanen' }));
    expect(await screen.findByText('Daftar karyawan')).toBeTruthy();
    expect(String(dipanggilHapus()[0]?.[0])).toContain('/hris/kelola/karyawan/u1');
  });

  it('tombol hapus mati sampai nama karyawan diketik benar, dan kosong lagi setelah batal', async () => {
    pasang(['hris']);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus karyawan' }));
    const tombol = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Hapus permanen' });
    await screen.findByLabelText(/Ketik nama karyawan/);
    expect(tombol().disabled).toBe(true);
    await ketikNama('And');
    expect(tombol().disabled).toBe(true);
    fireEvent.click(tombol());
    expect(dipanggilHapus()).toHaveLength(0);
    await ketikNama('Andi');
    expect(tombol().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus karyawan' }));
    expect((await screen.findByLabelText<HTMLInputElement>(/Ketik nama karyawan/)).value).toBe('');
  });

  it('menampilkan alasan server saat ditolak', async () => {
    pasang(['*'], 'Akun superadmin tidak bisa dihapus dari HRIS.');
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus karyawan' }));
    await ketikNama('Andi');
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus permanen' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Akun superadmin tidak bisa dihapus dari HRIS.')).toBeTruthy();
  });

  it('tidak tampil untuk karyawan aktif atau bukan admin HRIS', async () => {
    pasang([]);
    tampil();
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Hapus karyawan' })).toBeNull();
    cleanup();
    pasang(['hris']);
    tampil(true);
    expect(screen.queryByRole('button', { name: 'Hapus karyawan' })).toBeNull();
  });
});
