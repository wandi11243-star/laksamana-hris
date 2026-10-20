import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKelola } from './TataLetakKelola';
import { SegeraHadir } from '../halaman/SegeraHadir';
import { PenyediaAuth } from '../lib/auth';

// ADR-0012 issue #23: Organisasi + Jadwal groups appear for HR and Kepala
// Divisi, never for crew; every new link opens its placeholder route.
const tautanBaru = [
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

describe('TataLetakKelola grup Organisasi dan Jadwal', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('tampil untuk HR beserta keenam tautan', async () => {
    pasangMock('semua');
    tampil();
    expect(await screen.findByText('Organisasi')).toBeTruthy();
    expect(await screen.findByText('Jadwal')).toBeTruthy();
    for (const [label] of tautanBaru) {
      expect(await screen.findByRole('link', { name: new RegExp(`^${label}$`) })).toBeTruthy();
    }
  });

  it('tampil untuk Kepala Divisi', async () => {
    pasangMock('divisi');
    tampil();
    expect(await screen.findByText('Organisasi')).toBeTruthy();
    expect(await screen.findByText('Jadwal')).toBeTruthy();
  });

  it('tersembunyi untuk kru biasa, menu lama tetap ada', async () => {
    pasangMock('sendiri');
    tampil();
    await waitFor(() => expect(screen.getByRole('link', { name: /^Dasbor$/ })).toBeTruthy());
    expect(screen.queryByText('Organisasi')).toBeNull();
    expect(screen.queryByText('Jadwal')).toBeNull();
    for (const [label] of tautanBaru) {
      expect(screen.queryByRole('link', { name: new RegExp(`^${label}$`) })).toBeNull();
    }
  });

  it('setiap tautan baru membuka halaman placeholder', async () => {
    pasangMock('semua');
    tampil();
    for (const [label, judul] of tautanBaru) {
      const tautan = await screen.findByRole('link', { name: new RegExp(`^${label}$`) });
      fireEvent.click(tautan);
      expect(await screen.findByRole('heading', { name: judul })).toBeTruthy();
      expect(await screen.findByText('Layar ini segera hadir.')).toBeTruthy();
      fireEvent.click(await screen.findByRole('link', { name: /^Dasbor$/ }));
      await waitFor(() => expect(screen.getByText('Halaman Dasbor.')).toBeTruthy());
    }
  });
});
