import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKelola } from './TataLetakKelola';
import { SegeraHadir } from '../halaman/SegeraHadir';
import { PenyediaAuth } from '../lib/auth';

// Hub Kelola: 4 hub (Operasional, Organisasi & talenta, Jadwal & kinerja,
// Hak & pengaturan) menggantikan 22 pil datar. Judul hub sekali klik menuju
// pintu utama hub; chevron melipat sub-daftar. Di HP grup dibaca lewat
// tombol Menu (slideover kanan); grup berisi rute aktif mulai terbuka.
const HUB = [
  'Operasional',
  'Organisasi & talenta',
  'Jadwal & kinerja',
  'Hak & pengaturan',
] as const;

const tautanMaster = [
  ['Karyawan', 'Karyawan'],
  ['Struktur', 'Struktur Organisasi'],
  ['Divisi', 'Divisi'],
  ['Jabatan', 'Jabatan'],
  ['Roster', 'Roster'],
  ['Shift', 'Shift'],
] as const;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasangMock(lingkup: string) {
  global.fetch = vi.fn(async (url: string) => {
    if (String(url).endsWith('/hris/me/today')) {
      return json({ lingkup, perhatian: [] });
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
            <Route path="kelola" element={<TataLetakKelola />}>
              <Route index element={<p>Halaman Dasbor.</p>} />
              <Route path="karyawan" element={<SegeraHadir judul="Karyawan" />} />
              <Route path="struktur" element={<SegeraHadir judul="Struktur Organisasi" />} />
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

function lipat(menu: HTMLElement, hub: string) {
  fireEvent.click(within(menu).getByRole('button', { name: new RegExp(`^(Buka|Tutup) ${hub}$`) }));
}

describe('TataLetakKelola hub', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tampil untuk HR beserta keempat hub dan tautan master', async () => {
    pasangMock('semua');
    tampil();
    const menu = await bukaMenu();
    for (const hub of HUB) {
      expect(within(menu).getByText(hub)).toBeTruthy();
    }
    lipat(menu, 'Organisasi & talenta');
    lipat(menu, 'Jadwal & kinerja');
    for (const [label] of tautanMaster) {
      expect(within(menu).getByRole('link', { name: new RegExp(`^${label}$`) })).toBeTruthy();
    }
  });

  it('judul hub sekali klik menuju pintu utama hub', async () => {
    pasangMock('semua');
    tampil();
    const menu = await bukaMenu();
    fireEvent.click(within(menu).getByRole('link', { name: /Organisasi & talenta/ }));
    expect(await screen.findByRole('heading', { name: 'Karyawan' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu Kelola' })).toBeNull());
  });

  it('tampil untuk Kepala Divisi', async () => {
    pasangMock('divisi');
    tampil();
    const menu = await bukaMenu();
    lipat(menu, 'Organisasi & talenta');
    expect(within(menu).getByRole('link', { name: /^Karyawan$/ })).toBeTruthy();
  });

  it('tersembunyi untuk kru biasa, menu harian tetap ada', async () => {
    pasangMock('sendiri');
    tampil();
    const menu = await bukaMenu();
    for (const hub of HUB) {
      expect(within(menu).getByText(hub)).toBeTruthy();
    }
    lipat(menu, 'Organisasi & talenta');
    lipat(menu, 'Jadwal & kinerja');
    for (const [label] of tautanMaster) {
      expect(within(menu).queryByRole('link', { name: new RegExp(`^${label}$`) })).toBeNull();
    }
    lipat(menu, 'Operasional');
    expect(within(menu).getByRole('link', { name: /^Antrean$/ })).toBeTruthy();
  });

  it('tautan hub membuka halaman lalu menutup menu', async () => {
    pasangMock('semua');
    tampil();
    let menu = await bukaMenu();
    lipat(menu, 'Organisasi & talenta');
    fireEvent.click(within(menu).getByRole('link', { name: /^Karyawan$/ }));
    expect(await screen.findByRole('heading', { name: 'Karyawan' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu Kelola' })).toBeNull());
    menu = await bukaMenu();
    expect(within(menu).getByRole('link', { name: /^Karyawan$/ })).toBeTruthy();
  });
});
