import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimOtomatis, daftarHilang } from './TimOtomatis';
import { halamanPalsu } from '../../lib/halaman-palsu';
import { PenyediaAuth } from '../../lib/auth';

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

const tanpaDampak = { akses_hilang: [], akses_baru: [], tim_hilang: [], tim_baru: [], stock_hilang: [], stock_baru: [], jadwal: null };

const baris = [
  {
    user_id: 'u1', nama: 'Ayu', divisi: 'Office', jabatan_id: 'j1', jabatan: 'Director',
    tim_sekarang: 'Office, CEO', tim_usulan: 'Office', sama: false,
    dampak: { ...tanpaDampak, akses_hilang: ['Modul Jadwal', 'Modul DW'], tim_hilang: ['Manajemen'], ada_yang_hilang: true },
  },
  {
    user_id: 'u2', nama: 'Budi', divisi: 'Bar', jabatan_id: 'j2', jabatan: 'Barista',
    tim_sekarang: 'Bar', tim_usulan: 'Bar, Head', sama: false,
    dampak: { ...tanpaDampak, ada_yang_hilang: false },
  },
  {
    user_id: 'u3', nama: 'Citra', divisi: 'Kitchen', jabatan_id: null, jabatan: null,
    tim_sekarang: 'Kitchen', tim_usulan: 'Kitchen', sama: true, dampak: null,
  },
];

function tampil() {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST' && u.includes('/tim-otomatis/terapkan')) {
      const body = JSON.parse(String(init.body)) as { user_ids: string[] };
      return json({ hasil: body.user_ids.map((id) => ({ user_id: id, nama: id, status: 'diterapkan', pesan: 'ok' })) });
    }
    if (init?.method === 'PUT' && u.includes('/tim-otomatis/label')) return json({ label: { j2: 'Head' } });
    if (u.includes('/hris/kelola/tim-otomatis')) {
      const semua = baris as { user_id: string; nama: string; sama: boolean; tim_usulan: string | null; dampak: { ada_yang_hilang: boolean } | null }[];
      const berbeda = semua.filter((b) => !b.sama && b.tim_usulan !== null);
      const tampil = new URL(u, 'http://uji').searchParams.has('beda') ? semua.filter((b) => !b.sama) : semua;
      return halamanPalsu(u, tampil, {
        semua: semua.length,
        berbeda: berbeda.length,
        aman: berbeda.filter((b) => !b.dampak?.ada_yang_hilang).map((b) => ({ user_id: b.user_id, nama: b.nama })),
      }, (potongan) => ({ label: { j2: 'Head' }, baris: potongan }));
    }
    if (u.includes('/hris/kelola/jabatan')) {
      return json({
        level: [],
        jabatan: [
          { id: 'j1', nama: 'Director', level: 'Manajemen', level_urutan: 9, aktif: true },
          { id: 'j2', nama: 'Barista', level: 'Staff', level_urutan: 3, aktif: true },
        ],
      });
    }
    return json({});
  });
  global.fetch = f as never;
  localStorage.setItem('hris_token', 'tes');
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PenyediaAuth>
          <TimOtomatis />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

const panggilan = (f: ReturnType<typeof vi.fn>, metode: string, potongan: string) =>
  f.mock.calls.filter(([u, i]) => String(u).includes(potongan) && (i as RequestInit | undefined)?.method === metode);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('TimOtomatis', () => {
  it('lists every loss as a phrase', () => {
    expect(daftarHilang({ ...tanpaDampak, akses_hilang: ['Modul Jadwal'], stock_hilang: ['Bar'], jadwal: { dari: 'bar', ke: 'nonshift' }, ada_yang_hilang: true }))
      .toEqual(['Akses Modul Jadwal', 'Stok Bar', 'Divisi jadwal bar → nonshift']);
    expect(daftarHilang(null)).toEqual([]);
  });

  it('shows losses and hides rows that already match', async () => {
    tampil();
    expect(await screen.findByText('Hilang: Akses Modul Jadwal')).toBeTruthy();
    expect(screen.getByText('Hilang: Tim beranda Manajemen')).toBeTruthy();
    expect(screen.queryByText('Citra')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Yang berbeda saja' }));
    expect(await screen.findByText('Citra')).toBeTruthy();
  });

  it('needs a confirmation before applying a change that takes access away', async () => {
    const f = tampil();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Pilih Ayu' }));
    const tombol = screen.getByRole('button', { name: 'Terapkan ke 1 orang' });
    expect(tombol.hasAttribute('disabled') || tombol.getAttribute('data-disabled') !== null).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('Ayu');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Saya paham akses ini hilang' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan ke 1 orang' }));
    await waitFor(() => expect(panggilan(f, 'POST', '/terapkan')).toHaveLength(1));
    const body = JSON.parse(String((panggilan(f, 'POST', '/terapkan')[0]?.[1] as RequestInit).body));
    expect(body).toEqual({ user_ids: ['u1'], izinkan_hilang: ['u1'] });
    expect(await screen.findByText('Diterapkan')).toBeTruthy();
  });

  it('selects only rows without a loss in one click', async () => {
    const f = tampil();
    await screen.findByText('Budi');
    fireEvent.click(screen.getByRole('button', { name: 'Pilih yang tanpa akses hilang' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan ke 1 orang' }));
    await waitFor(() => expect(panggilan(f, 'POST', '/terapkan')).toHaveLength(1));
    const body = JSON.parse(String((panggilan(f, 'POST', '/terapkan')[0]?.[1] as RequestInit).body));
    expect(body).toEqual({ user_ids: ['u2'], izinkan_hilang: [] });
  });

  it('saves only the labels that changed', async () => {
    const f = tampil();
    const isian = await screen.findByLabelText('Label Tim Director');
    fireEvent.change(isian, { target: { value: 'CEO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan 1 label' }));
    await waitFor(() => expect(panggilan(f, 'PUT', '/tim-otomatis/label')).toHaveLength(1));
    const body = JSON.parse(String((panggilan(f, 'PUT', '/tim-otomatis/label')[0]?.[1] as RequestInit).body));
    expect(body).toEqual({ label: { j1: 'CEO' } });
    expect(await screen.findByText(/Label tersimpan/)).toBeTruthy();
  });
});
