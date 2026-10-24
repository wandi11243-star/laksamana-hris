import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKelola } from './TataLetakKelola';
import { SegeraHadir } from '../halaman/SegeraHadir';
import { PenyediaAuth } from '../lib/auth';

// Menu Kelola (desain ulang Okt 2026): grup Mulai, Tim, Kehadiran, Aturan
// selalu terbuka; "Lainnya" terlipat sampai dibuka atau berisi rute aktif.
// Di HP menu dibaca lewat tombol Menu (slideover kanan).
const GRUP = ['Mulai', 'Tim', 'Kehadiran', 'Aturan'] as const;

const tautanMaster = [
  ['Karyawan', 'Karyawan'],
  ['Organisasi', 'Struktur Organisasi'],
  ['Roster', 'Roster'],
] as const;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasangMock(bolehKelola: boolean) {
  global.fetch = vi.fn(async (url: string) => {
    if (String(url).endsWith('/hris/me/today')) {
      return json({ lingkup: bolehKelola ? 'semua' : 'divisi', bolehKelola, perhatian: [] });
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'unknown' } }), { status: 500 });
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola']}>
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
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tampil untuk administrator beserta grup dan tautan master', async () => {
    pasangMock(true);
    tampil();
    const menu = await bukaMenu();
    for (const g of GRUP) {
      expect(within(menu).getByText(g)).toBeTruthy();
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
});
