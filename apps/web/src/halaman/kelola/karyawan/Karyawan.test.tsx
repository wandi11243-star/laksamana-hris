import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DaftarKaryawan } from './DaftarKaryawan';
import { direktoriPalsu } from './direktori-palsu';
import { ProsesKeluar } from './ProsesKeluar';
import { TambahKaryawan } from './TambahKaryawan';
import { hariIniWib } from './kontrak';
import { PenyediaAuth } from '../../../lib/auth';

// Daftar, Tambah and Proses keluar (Claude's half of the Kelola Karyawan
// redesign). Ports the old Karyawan.test cases "alur tambah menyimpan lalu
// menampilkan hasil" (wizard), "alur keluar 409 menampilkan bawahan"
// (impact list, now blocking before the save) and "kepala divisi hanya
// baca" (no add button).

function tambahHari(n: number): string {
  const d = new Date(`${hariIniWib()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const dasar = {
  aktif: true, tim: '', divisi_impor: null, jabatan_impor: null, atasan_user_id: null, shift_bawaan: null, atasan: null,
  akhir_percobaan: null, tanggal_keluar: null, alasan_keluar: null, catatan_keluar: null, berubah: 5,
  jenis_kelamin: 'L', tanggal_lahir: '1995-05-05', alamat: 'Jl. Mawar 1', kontak_darurat_nama: 'Ibu', kontak_darurat_hp: '0812', no_hp: '0813',
};
const andi = {
  ...dasar, user_id: 'u1', nama: 'Andi', divisi: { id: 3, kode: 'kitchen', nama: 'Kitchen', jenis: 'shift' },
  jabatan: { id: 7, nama: 'Koki', level: 'Staf', level_urutan: 2 }, status_kerja: 'KONTRAK', tanggal_gabung: '2024-01-10',
  akhir_kontrak: tambahHari(12), nik: '3174000000000001',
};
const budi = {
  ...dasar, user_id: 'u2', nama: 'Budi', divisi: { id: 3, kode: 'kitchen', nama: 'Kitchen', jenis: 'shift' },
  jabatan: null, status_kerja: 'TETAP', tanggal_gabung: '2023-02-01', akhir_kontrak: null, nik: null,
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasang({ lingkup = 'semua', struktur = [] as unknown[], peringatan = [] as string[] } = {}) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const m = init?.method ?? 'GET';
    if (u.endsWith('/hris/me/today')) return json({ lingkup, bolehKelola: true, perhatian: [] });
    if (u.includes('/hris/kelola/karyawan-calon')) return json([{ user_id: 'u9', nama: 'Citra Lama', tim: 'bar' }]);
    if (m === 'POST' && u.endsWith('/hris/kelola/karyawan')) return json({ ...andi, user_id: 'u10', peringatan });
    if (m === 'POST' && u.endsWith('/keluar')) return json(andi);
    if (u.includes('/hris/kelola/karyawan/u1')) return json(andi);
    if (u.includes('/hris/kelola/direktori')) return direktoriPalsu(u, [andi, budi] as never, [], ['u1']);
    if (u.includes('/hris/kelola/karyawan')) return json([andi, budi]);
    if (u.endsWith('/hris/kelola/divisi')) return json([{ id: 3, kode: 'kitchen', nama: 'Kitchen', jenis: 'shift', aktif: true, urutan: 1, anggota: 2, kepala: [], berubah: 1 }]);
    if (u.endsWith('/hris/kelola/jabatan')) return json({ level: [], jabatan: [] });
    if (u.endsWith('/hris/kelola/shift')) return json([]);
    if (u.endsWith('/hris/faces')) return json([{ user_id: 'u1' }]);
    if (u.endsWith('/hris/kelola/struktur')) return json(struktur);
    return new Response(JSON.stringify({ error: { code: 'x', message: 'x' } }), { status: 500 });
  }) as never;
}

function panggil(method: string, akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1]?.method ?? 'GET') === method && String(c[0]).endsWith(akhir),
  );
}

function tampil(el: React.ReactElement, url: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/kelola/karyawan" element={el} />
            <Route path="/kelola/karyawan/baru" element={el} />
            <Route path="/kelola/karyawan/:userId" element={<p>Profil terbuka.</p>} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Daftar karyawan', () => {
  it('filter cepat menghitung tindak lanjut dan menyaring tabel', async () => {
    pasang();
    tampil(<DaftarKaryawan />, '/kelola/karyawan');
    const kontrak = await screen.findByRole('button', { name: /Kontrak hampir habis/ });
    await waitFor(() => expect(within(kontrak).getByText('1')).toBeTruthy());
    expect(within(screen.getByRole('button', { name: /Perlu dilengkapi/ })).getByText('1')).toBeTruthy();
    // Face status loads after the role check, so its count arrives later.
    await waitFor(() => expect(within(screen.getByRole('button', { name: /Wajah belum terdaftar/ })).getByText('1')).toBeTruthy());
    fireEvent.click(kontrak);
    expect((await screen.findAllByText('12 hari lagi')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryAllByText('Budi')).toHaveLength(0));
  });

  it('badge kontrak lewat membungkus teks agar sel status tidak melebar', async () => {
    const lewat = { ...andi, akhir_kontrak: tambahHari(-45), kontrak_sisa_hari: -45 };
    pasang();
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
      if (u.includes('/hris/kelola/direktori')) return direktoriPalsu(u, [lewat] as never);
      if (u.endsWith('/hris/kelola/divisi')) return json([]);
      if (u.endsWith('/hris/faces')) return json([{ user_id: 'u1' }]);
      return new Response(JSON.stringify({ data: [] }));
    }) as never;
    tampil(<DaftarKaryawan />, '/kelola/karyawan');
    const badges = await screen.findAllByText('Kontrak lewat 45 hari');
    const badge = badges.find((el) => el.closest('[data-slot="table-container"]'))!;
    expect(badge.className).toContain('max-w-36');
    expect(badge.className).toContain('whitespace-normal');
    expect(badge.closest('[data-slot="table-container"]')).toBeTruthy();
  });

  it('kepala divisi tidak melihat tombol tambah', async () => {
    pasang({ lingkup: 'divisi' });
    tampil(<DaftarKaryawan />, '/kelola/karyawan');
    expect((await screen.findAllByText('Andi')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /Tambah karyawan/ })).toBeNull();
  });
});

describe('Tambah karyawan', () => {
  it('akun baru melewati tiga langkah lalu membuka profil', async () => {
    pasang();
    tampil(<TambahKaryawan />, '/kelola/karyawan/baru');
    fireEvent.click(await screen.findByRole('radio', { name: /Buat akun baru/ }));
    fireEvent.click(screen.getByRole('button', { name: /Lanjut ke pekerjaan/ }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nama lengkap'), { target: { value: 'Citra' } });
    fireEvent.click(screen.getByRole('button', { name: /Lanjut ke pekerjaan/ }));
    fireEvent.change(await screen.findByLabelText('Divisi'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Lanjut ke data pribadi/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lengkapi nanti' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan karyawan' }));
    await waitFor(() => expect(panggil('POST', '/hris/kelola/karyawan')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST', '/hris/kelola/karyawan')[0]?.[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ nama: 'Citra', divisi_id: '3', status_kerja: 'PROBATION' });
    expect(await screen.findByText('Profil terbuka.')).toBeTruthy();
  });

  it('peringatan server tampil sebelum membuka profil', async () => {
    pasang({ peringatan: ['Data HR di akun Office belum diperbarui.'] });
    tampil(<TambahKaryawan />, '/kelola/karyawan/baru');
    fireEvent.click(await screen.findByRole('radio', { name: /Buat akun baru/ }));
    fireEvent.change(screen.getByLabelText('Nama lengkap'), { target: { value: 'Citra' } });
    fireEvent.click(screen.getByRole('button', { name: /Lanjut ke pekerjaan/ }));
    fireEvent.change(await screen.findByLabelText('Divisi'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Lanjut ke data pribadi/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lengkapi nanti' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan karyawan' }));
    expect(await screen.findByText('Data HR di akun Office belum diperbarui.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Buka profil' })).toBeTruthy();
  });
});

describe('Proses keluar', () => {
  function tampilKeluar(tersimpan = vi.fn()) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <ProsesKeluar karyawan={{ ...andi, bawahan: [], riwayat: [] } as never} terbuka tutup={vi.fn()} tersimpan={tersimpan} />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    return tersimpan;
  }
  const node = (user_id: string, atasan: string | null, otomatis = false) => ({
    user_id, nama: user_id === 'u2' ? 'Budi' : user_id, jabatan: null, level_urutan: 1, divisi_id: 3, divisi: 'Kitchen',
    atasan_user_id: atasan, atasan_otomatis: otomatis,
  });

  it('bawahan langsung mengunci simpan sampai dipindah', async () => {
    pasang({ struktur: [node('u1', null), node('u2', 'u1')] });
    tampilKeluar();
    expect(await screen.findByText('1 bawahan perlu dipindah')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pindahkan' })).toBeTruthy();
    const simpan = screen.getByRole('button', { name: 'Simpan proses keluar' });
    expect((simpan as HTMLButtonElement).disabled || simpan.getAttribute('data-disabled') !== null).toBe(true);
  });

  it('bawahan otomatis tidak mengunci dan simpan mengirim versi terbaru', async () => {
    pasang({ struktur: [node('u1', null), node('u2', 'u1', true)] });
    const tersimpan = tampilKeluar();
    expect(await screen.findByText('Tidak ada bawahan yang perlu dipindah.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan proses keluar' }));
    await waitFor(() => expect(panggil('POST', '/hris/kelola/karyawan/u1/keluar')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST', '/hris/kelola/karyawan/u1/keluar')[0]?.[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ alasan: 'RESIGN', berubah: 5, tanggal: hariIniWib() });
    await waitFor(() => expect(tersimpan).toHaveBeenCalled());
  });
});
