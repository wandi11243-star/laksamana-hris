import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKelola } from './TataLetakKelola';
import { SegeraHadir } from '../halaman/SegeraHadir';
import { PenyediaAuth } from '../lib/auth';

// Menu Kelola (desain ulang Okt 2026): grup Mulai, Tim, Kehadiran, Aturan
// selalu terbuka; "Lainnya" terlipat sampai dibuka atau berisi rute aktif.
const GRUP = ['Mulai', 'Tim', 'Kehadiran', 'Payroll', 'Pengaturan'] as const;

const tautanMaster = [
  ['Karyawan', 'Karyawan'],
  ['Organisasi', 'Struktur Organisasi'],
  ['Roster', 'Roster'],
] as const;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasangMock(bolehKelola: boolean, bolehFinance = false) {
  global.fetch = vi.fn(async (url: string) => {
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
    expect(within(menu).queryByRole('link', { name: /^Tiket$/ })).toBeNull();
    fireEvent.click(within(menu).getByRole('button', { name: 'Lainnya' }));
    expect(within(menu).getByRole('link', { name: /^Tiket$/ })).toBeTruthy();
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

  it('rute topik pengaturan membuka submenu dan menandai topiknya', async () => {
    pasangMock(true);
    tampil('/kelola/pengaturan/cuti');
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    const topik = await within(nav).findByRole('link', { name: 'Cuti dan izin' });
    expect(topik.getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Absensi dan jam' }).getAttribute('aria-current')).toBeNull();
    expect(within(nav).getByRole('button', { name: 'Tutup submenu Pengaturan' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('menu desktop bisa diciutkan dan pilihan diingat', async () => {
    pasangMock(true);
    tampil();
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Ciutkan menu' }));
    expect(window.localStorage.getItem('kelola-sidebar-ciut')).toBe('1');
    expect(within(nav).getByRole('link', { name: 'Karyawan' }).textContent).toBe('');
    expect(within(nav).getByRole('button', { name: 'Lebarkan menu' })).toBeTruthy();
    cleanup();
    tampil();
    const navLagi = await screen.findByRole('navigation', { name: 'Kelola' });
    expect(within(navLagi).getByRole('button', { name: 'Lebarkan menu' })).toBeTruthy();
  });

  it('pengguna Finance saja hanya melihat menu gaji', async () => {
    pasangMock(false, true);
    tampil('/kelola/payroll/run');
    const nav = await screen.findByRole('navigation', { name: 'Kelola' });
    const tautan = within(nav).getAllByRole('link').map((a) => a.textContent);
    expect(tautan).toEqual(['Gaji bulanan', 'Laporan gaji', 'Kembali ke layar kru']);
  });

  it('HR melihat Delegasi persetujuan di grup Tim', async () => {
    pasangMock(true);
    tampil();
    const menu = await bukaMenu();
    expect(within(menu).getByRole('link', { name: /^Delegasi persetujuan$/ }).getAttribute('href')).toBe('/kelola/delegasi');
  });
});
