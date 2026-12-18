import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { ProfilKaryawan } from './ProfilKaryawan';

const detail = {
  user_id: 'u1', nama: 'Kru A', aktif: true, tim: '',
  divisi: { id: 3, kode: 'BAR', nama: 'Divisi Bar', jenis: 'shift' }, divisi_impor: null,
  jabatan: { id: 7, nama: 'Bartender', level: 'Pelaksana', level_urutan: 3 }, jabatan_impor: null,
  atasan_user_id: null, atasan: null, shift_bawaan: null, status_kerja: 'KONTRAK',
  tanggal_gabung: '2025-08-01', akhir_percobaan: null, akhir_kontrak: '2026-11-05',
  tanggal_keluar: null, alasan_keluar: null, catatan_keluar: null, berubah: 5,
  nik: '3174000000000001', jenis_kelamin: 'L', tanggal_lahir: '1995-05-05',
  alamat: 'Jl. Mawar 1', kontak_darurat_nama: 'Ibu', kontak_darurat_hp: '0812000',
  no_hp: '0812001', email: 'kru@example.com', bawahan: [], riwayat: [],
};

// Keys a server sends once it has the extra personal-data columns.
const tambahan = {
  tempat_lahir: 'Medan', agama: 'KRISTEN', status_nikah: 'KAWIN', golongan_darah: 'B', alamat_ktp: 'Jl. KTP 9', bpjs_tk: null, bpjs_kes: '0001234567890',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasangMock(opsi: { lingkup?: string; gagalPunch?: boolean; tambahan?: boolean; pelanggaran?: unknown[] } = {}) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const isi = opsi.tambahan ? { ...detail, ...tambahan } : detail;
    if (u.endsWith('/hris/me/today')) return json({ lingkup: opsi.lingkup ?? 'semua' });
    if (u.includes('/hris/kelola/karyawan/u1') && init?.method === 'PATCH') return json(isi);
    if (u.includes('/hris/kelola/karyawan/u1')) return json(isi);
    if (u.includes('/hris/kelola/divisi')) return json([detail.divisi]);
    if (u.includes('/hris/kelola/jabatan')) return json({ level: [], jabatan: [detail.jabatan].map((j) => ({ ...j, aktif: true })) });
    if (u.includes('/hris/kelola/shift')) return json([]);
    if (u.includes('/hris/punches')) return opsi.gagalPunch ? json({ error: { code: 'gagal', message: 'offline' } }, 500) : json({ ketukan: [] });
    if (u.includes('/hris/balances')) return json([{ user_id: 'u1', CUTI: { saldo: 5, jatah_tahunan: 12 }, PH: { saldo: 2, hangus_dekat: [] } }]);
    if (u.includes('/hris/pelanggaran')) return json(opsi.pelanggaran ?? []);
    if (u.includes('/hris/faces')) return json([{ user_id: 'u1' }]);
    if (u.includes('/hris/roster')) return json({ bulan: new URL(`http://local${u}`).searchParams.get('bulan'), sel: [], shift: [] });
    return json([]);
  }) as never;
}

function Lokasi() {
  const location = useLocation();
  return <output data-testid="lokasi">{location.search}</output>;
}

function tampil(path = '/kelola/karyawan/u1', opsi: { lingkup?: string; gagalPunch?: boolean; tambahan?: boolean; pelanggaran?: unknown[] } = {}) {
  pasangMock(opsi);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><Lokasi /><Routes><Route path="/kelola/karyawan/:userId" element={<ProfilKaryawan />} /></Routes></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function patchCalls() {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((call) =>
    (call[1] as RequestInit | undefined)?.method === 'PATCH');
}

describe('ProfilKaryawan', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('SP yang sudah dibatalkan tidak tampil sebagai SP aktif', async () => {
    const sp = (id: string, status: string, keterangan: string) => ({
      id, user_id: 'u1', nama: 'Kru A', tanggal: '2026-07-18', jenis: 'Terlambat', tingkat: 'RINGAN', sp_ke: 1, keterangan, status,
    });
    tampil('/kelola/karyawan/u1', { pelanggaran: [sp('p1', 'DIBATALKAN', 'Sudah batal'), sp('p2', 'AKTIF', 'Masih berlaku')] });
    expect(await screen.findByText(/Masih berlaku/)).toBeTruthy();
    expect(screen.queryByText(/Sudah batal/)).toBeNull();
  });

  it('berpindah tab dan menyimpan pilihan di query', async () => {
    tampil();
    fireEvent.click(await screen.findByRole('tab', { name: 'Pekerjaan' }));
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).toContain('tab=pekerjaan'));
    expect(screen.getByRole('heading', { name: 'Pekerjaan' })).toBeTruthy();
  });

  it('mengirim hanya field pekerjaan beserta berlaku_dari', async () => {
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    fireEvent.change(await screen.findByLabelText('Tanggal gabung'), { target: { value: '2025-08-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    const body = JSON.parse(String(patchCalls()[0]?.[1]?.body ?? '{}')) as Record<string, unknown>;
    expect(body.berlaku_dari).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body).toMatchObject({ berubah: 5, tanggal_gabung: '2025-08-02', divisi_id: '3' });
    expect(Object.keys(body).sort()).toEqual([
      'akhir_kontrak', 'akhir_percobaan', 'atasan_user_id', 'berlaku_dari', 'berubah',
      'catatan', 'divisi_id', 'jabatan_id', 'shift_bawaan', 'status_kerja', 'tanggal_gabung',
    ].filter((key) => key !== 'catatan').sort());
  });

  it('data pribadi dikirim tanpa berlaku_dari', async () => {
    tampil('/kelola/karyawan/u1?tab=pribadi');
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    fireEvent.change(await screen.findByLabelText('HP'), { target: { value: '0812999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    const body = JSON.parse(String(patchCalls()[0]?.[1]?.body ?? '{}')) as Record<string, unknown>;
    expect(body.no_hp).toBe('0812999');
    expect(body).not.toHaveProperty('berlaku_dari');
    expect(body).not.toHaveProperty('divisi_id');
  });

  it('menampilkan dan mengirim data pribadi tambahan hanya bila server mengirim kuncinya', async () => {
    tampil('/kelola/karyawan/u1?tab=pribadi', { tambahan: true });
    expect(await screen.findByText('Kristen')).toBeTruthy();
    expect(screen.getByText('Menikah')).toBeTruthy();
    expect(screen.getByText('Medan')).toBeTruthy();
    expect(screen.getByText('0001234567890')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ubah' }));
    fireEvent.change(await screen.findByLabelText('Golongan darah'), { target: { value: 'O' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    const body = JSON.parse(String(patchCalls()[0]?.[1]?.body ?? '{}')) as Record<string, unknown>;
    expect(body).toMatchObject({ golongan_darah: 'O', agama: 'KRISTEN', tempat_lahir: 'Medan', bpjs_tk: '', bpjs_kes: '0001234567890' });
  });

  it('tidak menampilkan atau mengirim data pribadi tambahan bila server belum mendukung', async () => {
    tampil('/kelola/karyawan/u1?tab=pribadi');
    await screen.findByText('Jl. Mawar 1');
    expect(screen.queryByText('Agama')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ubah' }));
    await screen.findByLabelText('HP');
    expect(screen.queryByLabelText('Golongan darah')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    const body = JSON.parse(String(patchCalls()[0]?.[1]?.body ?? '{}')) as Record<string, unknown>;
    expect(body).not.toHaveProperty('agama');
    expect(body).not.toHaveProperty('bpjs_kes');
  });

  it('kepala divisi hanya baca tanpa tombol tulis dan tanpa data pribadi', async () => {
    tampil('/kelola/karyawan/u1?tab=pribadi', { lingkup: 'divisi' });
    await screen.findByRole('heading', { name: 'Kru A' });
    expect(screen.queryByRole('button', { name: 'Ubah' })).toBeNull();
    expect(screen.getByText('Data pribadi hanya tersedia untuk Pengelola.')).toBeTruthy();
    expect(screen.queryByText('3174000000000001')).toBeNull();
  });

  it('kartu ringkasan yang gagal menampilkan pesan sendiri', async () => {
    tampil('/kelola/karyawan/u1', { gagalPunch: true });
    expect(await screen.findByText('Gagal memuat kehadiran bulan ini.')).toBeTruthy();
    expect(await screen.findByText('Cuti tahunan')).toBeTruthy();
  });

  it('kartu Wajah hanya muncul untuk HR di Ringkasan', async () => {
    tampil();
    expect(await screen.findByRole('region', { name: 'Wajah Kru A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log cek' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeTruthy();
    cleanup();

    tampil('/kelola/karyawan/u1', { lingkup: 'divisi' });
    await screen.findByRole('heading', { name: 'Kru A' });
    await screen.findByText('Cuti tahunan');
    expect(screen.queryByRole('region', { name: 'Wajah Kru A' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some((call) =>
      String(call[0]).includes('/hris/faces'))).toBe(false);
  });
});
