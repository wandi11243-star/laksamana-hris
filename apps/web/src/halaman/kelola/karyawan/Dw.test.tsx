import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { DaftarKaryawan } from './DaftarKaryawan';
import { ProfilDw } from './ProfilDw';

// DW in Kelola: list rows and filter, profile visibility per role, and the
// writes that go to /dw/workers.

const karyawan = {
  user_id: 'u1', nama: 'Andi', aktif: true, tim: '', divisi: { id: 3, kode: 'kitchen', nama: 'Kitchen', jenis: 'shift' },
  jabatan: { id: 7, nama: 'Koki', level: 'Staf', level_urutan: 2 }, status_kerja: 'TETAP', tanggal_gabung: '2024-01-10',
  akhir_kontrak: null, akhir_percobaan: null, tanggal_keluar: null, nik: '1', jenis_kelamin: 'L', tanggal_lahir: '1990-01-01',
  alamat: 'x', kontak_darurat_nama: 'x', kontak_darurat_hp: '1', no_hp: '08', berubah: 1,
};
const rina = {
  id: 'DW1', nama: 'Rina', gender: 'Wanita', area: 'Rumbai', divisi: 'kitchen,bar', posisi: 'Kitchen Helper', skill: 'Masak',
  status: 'AKTIF', dibuatAt: 1, terakhirKerja: '2026-11-01', kerjaBulanIni: 3, hp: '0812111', bank: 'BCA lama',
  bayarJenis: 'BANK', bayarBank: 'BCA', bayarNomor: '123456', bayarNama: 'Rina S', catatan: 'rajin',
};
const peranHrd = { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HRD', divisi: [] };
const peranHead = { hrd: 0, head: 1, lihat: 1, admin: 0, nama: 'Kepala', divisi: ['kitchen'] };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasang(opsi: { dw?: 'hrd' | 'head' | 'tanpa' | 'rusak'; tulis?: Response } = {}) {
  const dw = opsi.dw ?? 'hrd';
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.includes('/dw/workers')) return opsi.tulis ?? json({ saved: true, id: 'DW9', baru: true });
    if (u.includes('/dw/overview')) {
      if (dw === 'tanpa') return new Response(JSON.stringify({ error: { code: 'module_not_granted', message: 'x' } }), { status: 403 });
      if (dw === 'rusak') return new Response(JSON.stringify({ error: { code: 'x', message: 'x' } }), { status: 500 });
      return json({ setting: {}, pekerja: [rina, { ...rina, id: 'DW2', nama: 'Budi', status: 'NONAKTIF', divisi: 'floor' }], peran: dw === 'hrd' ? peranHrd : peranHead });
    }
    if (u.includes('/hris/kelola/karyawan')) return json([karyawan]);
    if (u.endsWith('/hris/kelola/divisi')) return json([{ id: 3, kode: 'kitchen', nama: 'Kitchen', jenis: 'shift', aktif: true, urutan: 1, anggota: 1, kepala: [], berubah: 1 }]);
    if (u.endsWith('/hris/faces')) return json([]);
    return new Response(JSON.stringify({ error: { code: 'x', message: 'x' } }), { status: 500 });
  }) as never;
}

function tampil(url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/kelola/karyawan" element={<DaftarKaryawan />} />
            <Route path="/kelola/karyawan/dw/:dwId" element={<ProfilDw />} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function panggil(method: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1]?.method ?? 'GET') === method && String(c[0]).includes('/dw/workers'));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Daftar karyawan dengan DW', () => {
  it('menampilkan DW aktif dengan lencana DW di samping karyawan, default Semua', async () => {
    pasang();
    tampil('/kelola/karyawan');
    expect(await screen.findAllByText('Rina')).not.toHaveLength(0);
    expect(screen.getAllByText('Andi')).not.toHaveLength(0);
    expect(screen.getAllByText('DW').length).toBeGreaterThan(0);
    expect(screen.queryByText('Budi')).toBeNull();
  });

  it('filter Jenis DW menyembunyikan karyawan, Karyawan menyembunyikan DW', async () => {
    pasang();
    tampil('/kelola/karyawan');
    await screen.findAllByText('Rina');
    fireEvent.click(screen.getByRole('button', { name: /Jenis/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'DW' }));
    await waitFor(() => expect(screen.queryByText('Andi')).toBeNull());
    expect(screen.getAllByText('Rina')).not.toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /Jenis/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Karyawan' }));
    await waitFor(() => expect(screen.queryByText('Rina')).toBeNull());
    expect(screen.getAllByText('Andi')).not.toHaveLength(0);
  });

  it('tanpa akses DW (403) daftar tetap karyawan saja, tanpa filter Jenis, tombol, atau galat', async () => {
    pasang({ dw: 'tanpa' });
    tampil('/kelola/karyawan');
    await screen.findAllByText('Andi');
    expect(screen.queryByText('Rina')).toBeNull();
    expect(screen.queryByRole('button', { name: /Jenis/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tambah DW' })).toBeNull();
    expect(screen.queryByText(/Data DW belum dapat dimuat/)).toBeNull();
  });

  it('kepala divisi melihat DW tetapi tanpa tombol Tambah DW', async () => {
    pasang({ dw: 'head' });
    tampil('/kelola/karyawan');
    await screen.findAllByText('Rina');
    expect(screen.queryByRole('button', { name: 'Tambah DW' })).toBeNull();
  });

  it('galat selain 403 hanya memberi catatan kecil, karyawan tetap tampil', async () => {
    pasang({ dw: 'rusak' });
    tampil('/kelola/karyawan');
    await screen.findAllByText('Andi');
    expect(await screen.findByText(/Data DW belum dapat dimuat/)).toBeInTheDocument();
  });

  it('Tambah DW wajib divisi, lalu mengirim POST /dw/workers', async () => {
    pasang();
    tampil('/kelola/karyawan');
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah DW' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nama'), { target: { value: 'Sari' } });
    fireEvent.change(within(dialog).getByLabelText('No. HP'), { target: { value: '0812999' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Daftarkan' }));
    expect(await within(dialog).findByText('Centang minimal satu divisi')).toBeInTheDocument();
    expect(panggil('POST')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Bar' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Daftarkan' }));
    await waitFor(() => expect(panggil('POST')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST')[0]![1].body));
    expect(badan).toMatchObject({ nama: 'Sari', hp: '0812999', divisi: ['bar'], status: 'AKTIF', bayarJenis: 'BANK' });
  });
});

describe('Profil DW', () => {
  it('HRD melihat data, pembayaran dan aksi; Nonaktifkan mengirim seluruh baris lewat PUT', async () => {
    pasang();
    tampil('/kelola/karyawan/dw/DW1');
    expect(await screen.findByRole('heading', { name: 'Rina' })).toBeInTheDocument();
    expect(screen.getByText('0812111')).toBeInTheDocument();
    expect(screen.getByText('123456')).toBeInTheDocument();
    expect(screen.queryByText(/Gaji|Kontrak|Cuti/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nonaktifkan' }));
    await waitFor(() => expect(panggil('PUT')).toHaveLength(1));
    expect(String(panggil('PUT')[0]![0])).toContain('/dw/workers/DW1');
    expect(JSON.parse(String(panggil('PUT')[0]![1].body))).toMatchObject({
      status: 'NONAKTIF', bank: 'BCA lama', bayarNama: 'Rina S', bayarNomor: '123456', divisi: ['kitchen', 'bar'], posisi: ['Kitchen Helper'],
    });
  });

  it('kepala divisi tidak melihat rekening maupun aksi tulis', async () => {
    pasang({ dw: 'head' });
    tampil('/kelola/karyawan/dw/DW1');
    expect(await screen.findByRole('heading', { name: 'Rina' })).toBeInTheDocument();
    expect(screen.queryByText('123456')).toBeNull();
    expect(screen.queryByText('Pembayaran')).toBeNull();
    expect(screen.queryByText('Rina S')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ubah data' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hapus DW' })).toBeNull();
  });

  it('Hapus DW minta konfirmasi, lalu memanggil DELETE; pesan galat API ditampilkan', async () => {
    pasang({ tulis: new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Menghapus daily worker hanya bisa dilakukan HRD.' } }), { status: 403 }) });
    tampil('/kelola/karyawan/dw/DW1');
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus DW' }));
    expect(panggil('DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Yakin hapus?' }));
    await waitFor(() => expect(panggil('DELETE')).toHaveLength(1));
    expect(await screen.findByRole('alert')).toHaveTextContent('Menghapus daily worker hanya bisa dilakukan HRD.');
  });

  it('tanpa akses DW memberi keterangan tanpa galat', async () => {
    pasang({ dw: 'tanpa' });
    tampil('/kelola/karyawan/dw/DW1');
    expect(await screen.findByText('Akun ini tidak punya akses ke data DW.')).toBeInTheDocument();
  });
});
