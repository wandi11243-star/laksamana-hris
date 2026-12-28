import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKelola } from './TataLetakKelola';
import { SegeraHadir } from '../halaman/SegeraHadir';
import { PenyediaAuth } from '../lib/auth';

// Menu Kelola seperti sidebar Office: semua grup terbuka dan bisa dilipat,
// pilihan lipatan diingat per pengguna.
const GRUP = ['Mulai', 'Tim', 'Kehadiran', 'Payroll', 'Kontrol', 'Lainnya'] as const;

const tautanMaster = [
  ['Karyawan', 'Karyawan'],
  ['Organisasi', 'Struktur Organisasi'],
  ['Roster', 'Roster'],
] as const;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasangMock(bolehKelola: boolean, bolehFinance = false, jumlah?: Response, dw?: unknown) {
  global.fetch = vi.fn(async (url: string) => {
    if (String(url).includes('/dw/overview')) {
      return dw ? json(dw) : new Response(JSON.stringify({ error: { code: 'module_not_granted', message: 'x' } }), { status: 403 });
    }
    if (jumlah && String(url).endsWith('/hris/kelola/keputusan/jumlah')) return jumlah.clone();
    if (String(url).endsWith('/hris/me/today')) {
      return json({ lingkup: bolehKelola ? 'semua' : 'divisi', bolehKelola, bolehFinance, perhatian: [], siapa: { id: 'u1', nama: 'Rina HR' } });
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'unknown' } }), { status: 500 });
  }) as never;
}

function tampil(awal = '/kelola') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[awal]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/" element={<p>Beranda kru.</p>} />
            <Route path="kelola" element={<TataLetakKelola />}>
              <Route index element={<p>Halaman Dasbor.</p>} />
              <Route path="karyawan" element={<SegeraHadir judul="Karyawan" />} />
              <Route path="organisasi" element={<SegeraHadir judul="Struktur Organisasi" />} />
              <Route path="divisi" element={<SegeraHadir judul="Divisi" />} />
              <Route path="jabatan" element={<SegeraHadir judul="Jabatan" />} />
              <Route path="roster" element={<SegeraHadir judul="Roster" />} />
              <Route path="shift" element={<SegeraHadir judul="Shift" />} />
              <Route path="pengaturan/:topik" element={<SegeraHadir judul="Pengaturan" />} />
              <Route path="payroll/run" element={<SegeraHadir judul="Gaji bulanan" />} />
            </Route>
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function bukaMenu() {
  fireEvent.click(await screen.findByRole('button', { name: 'Menu' }));
  return screen.getByRole('dialog', { name: 'Menu Kelola' });
}

describe('TataLetakKelola menu', () => {
  afterEach(() => {
    window.localStorage.clear();
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tampil untuk administrator beserta grup dan tautan master', async () => {
    pasangMock(true);
    tampil();
    const menu = await bukaMenu();
    for (const g of GRUP) {
      expect(within(menu).getAllByText(g).length).toBeGreaterThan(0);
    }
    for (const [label] of tautanMaster) {
      expect(within(menu).getByRole('link', { name: new RegExp(`^${label}$`) })).toBeTruthy();
    }
    expect(within(menu).getByRole('link', { name: /^Tiket$/ })).toBeTruthy();
    expect(within(menu).getByRole('button', { name: 'Keluar' })).toBeTruthy();
  });

  it('grup yang dilipat diingat, kecuali grup berisi halaman aktif', async () => {
    pasangMock(true);
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Lainnya' }));
    fireEvent.click(within(nav).getByRole('button', { name: 'Tim' }));
    expect(within(nav).queryByRole('link', { name: 'Tiket' })).toBeNull();
    cleanup();
    tampil('/kelola/karyawan');
    const navLagi = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(within(navLagi).getByRole('button', { name: 'Lainnya' }).getAttribute('aria-expanded')).toBe('false');
    expect(within(navLagi).getByRole('link', { name: 'Karyawan' })).toBeTruthy();
  });

  it('Organisasi membuka halaman Organisasi', async () => {
    pasangMock(true);
    tampil();
    const menu = await bukaMenu();
    fireEvent.click(within(menu).getByRole('link', { name: /^Organisasi$/ }));
    expect(await screen.findByRole('heading', { name: 'Struktur Organisasi' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu Kelola' })).toBeNull());
  });

  it('mengalihkan Kepala Divisi ke Beranda kru', async () => {
    pasangMock(false);
    tampil();
    expect(await screen.findByText('Beranda kru.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });

  it('tersembunyi untuk kru biasa, menu harian tetap ada', async () => {
    pasangMock(false);
    tampil();
    expect(await screen.findByText('Beranda kru.')).toBeTruthy();
  });

  it('tautan menu membuka halaman lalu menutup menu', async () => {
    pasangMock(true);
    tampil();
    let menu = await bukaMenu();
    fireEvent.click(within(menu).getByRole('link', { name: /^Karyawan$/ }));
    expect(await screen.findByRole('heading', { name: 'Karyawan' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu Kelola' })).toBeNull());
    menu = await bukaMenu();
    expect(within(menu).getByRole('link', { name: /^Karyawan$/ })).toBeTruthy();
  });

  it('rute topik pengaturan menandai satu baris Pengaturan tanpa submenu', async () => {
    pasangMock(true);
    tampil('/kelola/pengaturan/cuti');
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(within(nav).getByRole('link', { name: 'Pengaturan' }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).queryByRole('link', { name: 'Cuti dan izin' })).toBeNull();
  });

  it('menu desktop bisa diciutkan dan pilihan diingat', async () => {
    pasangMock(true);
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    fireEvent.click(screen.getByRole('button', { name: 'Ciutkan menu' }));
    expect(window.localStorage.getItem('kelola-sidebar-ciut')).toBe('1');
    expect(within(nav).getByRole('link', { name: 'Karyawan' }).textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Lebarkan menu' })).toBeTruthy();
    cleanup();
    tampil();
    await screen.findByRole('navigation', { name: 'Kelola' });
    expect(screen.getByRole('button', { name: 'Lebarkan menu' })).toBeTruthy();
  });

  it('pengguna Finance saja hanya melihat menu gaji', async () => {
    pasangMock(false, true);
    tampil('/kelola/payroll/run');
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    const tautan = within(nav).getAllByRole('link').map((a) => a.textContent);
    // Brand and account links frame the menu; the account shows the initials.
    expect(tautan).toEqual(['Laksamana HRISKelola', 'Gaji bulanan', 'Laporan gaji', 'Beranda saya', 'Panduan penggunaan', 'RHRina HRFinance']);
  });

  function pasangAkses(ditutup: string[], adminModules: string[]) {
    global.fetch = vi.fn(async (url: string) => {
      if (String(url).endsWith('/me')) return json({ adminModules });
      if (String(url).endsWith('/hris/me/today')) {
        return json({ lingkup: 'semua', bolehKelola: true, perhatian: [], siapa: { id: 'u1', nama: 'Rina HR' }, halamanDitutup: ditutup });
      }
      return new Response(JSON.stringify({ error: { code: 'unknown', message: 'x' } }), { status: 500 });
    }) as never;
  }

  it('halaman yang ditutup hilang dari menu dan tidak bisa dibuka lewat alamat', async () => {
    pasangAkses(['/kelola/karyawan'], ['hris']);
    tampil('/kelola/karyawan');
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(within(nav).queryByRole('link', { name: 'Karyawan' })).toBeNull();
    expect(screen.getByText('Halaman ini ditutup untuk akun Anda.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Karyawan' })).toBeNull();
  });

  it('Kelola akses hanya muncul untuk superadmin, tanpa tautan ke layar kru', async () => {
    pasangAkses([], ['*']);
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(await within(nav).findByRole('link', { name: 'Kelola akses' })).toBeTruthy();
    expect(within(nav).queryByRole('link', { name: /layar kru/i })).toBeNull();
    cleanup();
    pasangAkses([], ['hris']);
    tampil();
    const nav2 = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(within(nav2).queryByRole('link', { name: 'Kelola akses' })).toBeNull();
  });

  it('HR melihat Delegasi persetujuan di grup Tim', async () => {
    pasangMock(true);
    tampil();
    const menu = await bukaMenu();
    expect(within(menu).getByRole('link', { name: /^Delegasi persetujuan$/ }).getAttribute('href')).toBe('/kelola/delegasi');
  });

  const urlDipanggil = () => (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
  const jumlahLengkap = { absen: 1, koreksi: 2, pengajuan: 3, ubah: 0, profil: 0, lembur: 1, klaim: 0, total: 7 };

  it('lencana Kotak keputusan memakai satu request jumlah, tanpa memuat daftar penuh', async () => {
    pasangMock(true, false, json(jumlahLengkap));
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    await waitFor(() => expect(within(nav).getByRole('link', { name: /Kotak keputusan/ }).textContent).toContain('7'));
    const urls = urlDipanggil();
    expect(urls.filter((u) => u.includes('/hris/kelola/keputusan/jumlah'))).toHaveLength(1);
    for (const terlarang of ['/hris/queue', '/hris/requests', '/hris/lembur', '/koreksi-absen', '/roster/riwayat', '/perubahan-profil', '/klaim']) {
      expect(urls.filter((u) => u.includes(terlarang))).toEqual([]);
    }
  });

  it('lencana hilang saat endpoint jumlah gagal', async () => {
    pasangMock(true, false, new Response(JSON.stringify({ error: { code: 'unknown', message: 'x' } }), { status: 500 }));
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    await waitFor(() => expect(urlDipanggil().some((u) => u.includes('/keputusan/jumlah'))).toBe(true));
    const tautan = within(nav).getByRole('link', { name: /Kotak keputusan/ });
    expect(tautan.textContent).toBe('Kotak keputusan');
  });

  it('pengguna Finance saja tidak memanggil endpoint jumlah', async () => {
    pasangMock(false, true, json(jumlahLengkap));
    tampil('/kelola/payroll/run');
    await screen.findByRole('navigation', { name: 'Kelola' });
    expect(urlDipanggil().some((u) => u.includes('/keputusan/jumlah'))).toBe(false);
  });

  const dwHrd = {
    setting: {}, pekerja: [],
    permintaan: [{ id: 'PM1', status: 'MENUNGGU' }, { id: 'PM2', status: 'DISETUJUI' }],
    ajuan: [{ id: 'AJ1', status: 'MENUNGGU' }],
    peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HR', divisi: [] },
  };

  it('Jadwal Parttime hanya ada di menu Tim untuk akun dengan akses DW', async () => {
    pasangMock(true);
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    await waitFor(() => expect(urlDipanggil().some((u) => u.includes('/dw/overview'))).toBe(true));
    expect(within(nav).queryByRole('link', { name: 'Jadwal Parttime' })).toBeNull();
    cleanup();
    pasangMock(true, false, undefined, dwHrd);
    tampil();
    const nav2 = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(await within(nav2).findByRole('link', { name: 'Jadwal Parttime' })).toBeTruthy();
  });

  it('lencana Kotak keputusan menambah DW yang menunggu HRD dari data DW yang sama', async () => {
    pasangMock(true, false, json(jumlahLengkap), dwHrd);
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    await waitFor(() => expect(within(nav).getByRole('link', { name: /Kotak keputusan/ }).textContent).toContain('9'));
    expect(urlDipanggil().filter((u) => u.includes('/keputusan/jumlah'))).toHaveLength(1);
  });

  it('pengguna Finance saja tidak memuat data DW', async () => {
    pasangMock(false, true, undefined, dwHrd);
    tampil('/kelola/payroll/run');
    await screen.findByRole('navigation', { name: 'Kelola' });
    expect(urlDipanggil().some((u) => u.includes('/dw/'))).toBe(false);
  });
});
