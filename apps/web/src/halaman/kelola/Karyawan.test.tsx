import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Karyawan } from './Karyawan';
import { PenyediaAuth } from '../../lib/auth';

// ADR-0012 issue #24: add flow writes and shows the result; the exit flow
// surfaces 409 masih_punya_bawahan with the handover list; heads read only.
const item = {
  user_id: 'u1',
  nama: 'Andi',
  aktif: true,
  tim: '',
  divisi: { id: 3, kode: 'DAPUR', nama: 'Dapur', jenis: 'shift' },
  divisi_impor: null,
  jabatan: { id: 7, nama: 'Koki', level: 'Pelaksana', level_urutan: 3 },
  jabatan_impor: null,
  atasan_user_id: null,
  shift_bawaan: null,
  atasan: null,
  status_kerja: 'TETAP',
  tanggal_gabung: '2024-01-10',
  akhir_percobaan: null,
  akhir_kontrak: null,
  tanggal_keluar: null,
  alasan_keluar: null,
  catatan_keluar: null,
  berubah: 5,
};

const detail = {
  ...item,
  nik: '3174000000000001',
  jenis_kelamin: 'L',
  tanggal_lahir: '1995-05-05',
  alamat: 'Jl. Mawar 1',
  kontak_darurat_nama: 'Ibu',
  kontak_darurat_hp: '0812000',
  no_hp: '0812001',
  email: 'andi@example.com',
  bawahan: [{ user_id: 'u2', nama: 'Budi' }],
  riwayat: [
    {
      kolom: 'jabatan', dari: 'Asisten', ke: 'Koki', berlaku_dari: '2024-06-01', catatan: null, oleh: 'HRD',
    },
  ],
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, message: string, status: number, details?: Record<string, unknown>): Response {
  return new Response(JSON.stringify({ error: { code, message, ...(details ? { details } : {}) } }), { status });
}

interface MockOpsi {
  lingkup?: string;
  daftar?: unknown[];
  keluar?: Response | unknown;
  tulis?: unknown;
}

function pasangMock(opsi: MockOpsi = {}) {
  const daftar = opsi.daftar ?? [item];
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: opsi.lingkup ?? 'semua', perhatian: [] });
    if (u.includes('/hris/kelola/karyawan-calon')) return json([]);
    if (u.includes('/hris/kelola/karyawan/u1/keluar')) {
      if (opsi.keluar instanceof Response) return opsi.keluar;
      return json({ ...detail, tanggal_keluar: '2026-11-01', alasan_keluar: 'RESIGN' });
    }
    if (u.includes('/hris/kelola/karyawan/u1/batal-keluar')) return json(detail);
    if (u.includes('/hris/kelola/karyawan/u1')) return json(detail);
    if (u.includes('/hris/kelola/karyawan') && init?.method === 'POST') {
      return json(opsi.tulis ?? { ...detail, peringatan: [] });
    }
    if (u.includes('/hris/kelola/karyawan')) return json(daftar);
    if (u.includes('/hris/kelola/divisi')) return json([]);
    if (u.includes('/hris/kelola/jabatan')) return json({ level: [], jabatan: [] });
    if (u.includes('/hris/kelola/shift')) return json([]);
    return galat('unknown', 'unknown', 500);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Karyawan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function panggil(method: string, akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1] as RequestInit | undefined)?.method === method && String(c[0]).endsWith(akhir),
  );
}

describe('Karyawan', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('alur tambah menyimpan lalu menampilkan hasil', async () => {
    pasangMock({ tulis: { ...detail, peringatan: ['Data HR di akun Office belum diperbarui.'] } });
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah' }));
    fireEvent.change(await screen.findByLabelText('Nama lengkap'), { target: { value: 'Citra' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan karyawan' }));
    await waitFor(() => expect(panggil('POST', '/hris/kelola/karyawan')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST', '/hris/kelola/karyawan')[0]?.[1]?.body ?? '{}'));
    expect(badan.nama).toBe('Citra');
    expect(await screen.findByText('Karyawan tersimpan.')).toBeTruthy();
    expect(await screen.findByText('Data HR di akun Office belum diperbarui.')).toBeTruthy();
  });

  it('alur keluar 409 menampilkan bawahan untuk dipindah', async () => {
    pasangMock({
      keluar: galat('masih_punya_bawahan', 'Pindahkan dulu bawahannya ke atasan lain.', 409, {
        bawahan: [{ user_id: 'u2', nama: 'Budi' }],
      }),
    });
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi' }));
    expect(await screen.findByRole('heading', { name: 'Andi' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    fireEvent.change(await screen.findByLabelText('Tanggal keluar'), { target: { value: '2026-11-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Catat keluar' }));
    expect(await screen.findByText('Pindahkan dulu bawahan ke atasan lain:')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Budi' })).toBeTruthy();
  });

  it('kepala divisi hanya baca tanpa tombol tulis', async () => {
    pasangMock({ lingkup: 'divisi' });
    tampil();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Andi' })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Tambah' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Jadikan' })).toBeNull();
  });
});
