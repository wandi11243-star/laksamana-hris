import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { ShiftParttimeBagian } from './ShiftParttime';

const hrd = { setting: {}, pekerja: [], ajuan: [], permintaan: [], peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HR', divisi: [] } };
const kepala = { ...hrd, peran: { hrd: 0, head: 1, lihat: 1, admin: 0, nama: 'Kepala', divisi: ['bar'] } };

function jawab(data: unknown, status = 200, meta: unknown = undefined): Response {
  return new Response(JSON.stringify(status >= 400 ? { error: data } : { data, ...(meta ? { meta } : {}) }), { status });
}

function pasang(overview: unknown, jam: unknown, tulis?: () => Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/dw/overview')) return overview === null ? jawab({ code: 'forbidden', message: 'x' }, 403) : jawab(overview);
    if (u.includes('/dw/settings') && (init?.method ?? 'GET') === 'GET') return jawab({ tarif: { A: 1 }, ...(jam === undefined ? {} : { jam }) }, 200, { version: '77' });
    if (init?.method === 'PUT') return tulis ? tulis() : jawab({ saved: true });
    return jawab({ code: 'x', message: 'x' }, 500);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><ShiftParttimeBagian /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const puts = () => (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => c[1]?.method === 'PUT');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Shift Jadwal Parttime', () => {
  it('menampilkan daftar shift pekerja harian', async () => {
    pasang(hrd, [{ n: 'Pagi', m: '08:00', s: '16:00' }, { n: 'Malam', m: '20:00', s: '02:00' }]);
    tampil();
    expect(await screen.findByText('Pagi')).toBeInTheDocument();
    expect(screen.getByText('08.00–16.00')).toBeInTheDocument();
    expect(screen.getByText('20.00–02.00 (lewat tengah malam)')).toBeInTheDocument();
  });

  it('kosong: mengajak menambah shift dulu', async () => {
    pasang(hrd, undefined);
    tampil();
    expect(await screen.findByText(/Belum ada shift untuk pekerja harian/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tambah shift parttime/ })).toBeInTheDocument();
  });

  it('menambah shift: menyimpan seluruh pengaturan dengan versi dan jam baru', async () => {
    pasang(hrd, [{ n: 'Pagi', m: '08:00', s: '16:00' }]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Tambah shift parttime/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nama shift'), { target: { value: 'Sore' } });
    fireEvent.change(within(dialog).getByLabelText('Jam mulai'), { target: { value: '16:00' } });
    fireEvent.change(within(dialog).getByLabelText('Jam selesai'), { target: { value: '23:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan shift' }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    const [url, init] = puts()[0] as [string, RequestInit];
    expect(url).toMatch(/\/dw\/settings\?version=77$/);
    expect(JSON.parse(String(init.body))).toEqual({
      tarif: { A: 1 },
      jam: [{ n: 'Pagi', m: '08:00', s: '16:00' }, { n: 'Sore', m: '16:00', s: '23:00' }],
    });
    expect(await screen.findByText('Shift Sore ditambahkan.')).toBeInTheDocument();
  });

  it('menolak nama kembar tanpa memanggil server', async () => {
    pasang(hrd, [{ n: 'Pagi', m: '08:00', s: '16:00' }]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Tambah shift parttime/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nama shift'), { target: { value: 'pagi' } });
    fireEvent.change(within(dialog).getByLabelText('Jam mulai'), { target: { value: '09:00' } });
    fireEvent.change(within(dialog).getByLabelText('Jam selesai'), { target: { value: '17:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan shift' }));
    expect(await within(dialog).findByText(/Sudah ada shift/)).toBeInTheDocument();
    expect(puts()).toHaveLength(0);
  });

  it('menghapus shift setelah ditanya', async () => {
    pasang(hrd, [{ n: 'Pagi', m: '08:00', s: '16:00' }, { n: 'Sore', m: '16:00', s: '23:00' }]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus Pagi' }));
    expect(puts()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Ya, hapus' }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(JSON.parse(String((puts()[0] as [string, RequestInit])[1].body)).jam).toEqual([{ n: 'Sore', m: '16:00', s: '23:00' }]);
  });

  it('bentrok versi: memberi tahu dan memuat ulang', async () => {
    pasang(hrd, [{ n: 'Pagi', m: '08:00', s: '16:00' }], () => jawab({ code: 'version_conflict', message: 'x' }, 409));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus Pagi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ya, hapus' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/baru saja diubah orang lain/);
  });

  it('non-HRD hanya melihat daftar, tanpa tombol ubah', async () => {
    pasang(kepala, [{ n: 'Pagi', m: '08:00', s: '16:00' }]);
    tampil();
    expect(await screen.findByText('Pagi')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tambah shift parttime/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hapus Pagi' })).toBeNull();
  });

  it('tanpa akses modul DW, bagian ini tidak tampil', async () => {
    pasang(null, []);
    tampil();
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: 'Shift Jadwal Parttime' })).toBeNull();
    expect(screen.queryByText(/Belum ada shift untuk pekerja harian/)).toBeNull();
  });
});
