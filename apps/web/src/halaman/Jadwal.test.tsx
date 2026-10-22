import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Jadwal } from './JadwalHalaman';
import { PenyediaAuth } from '../lib/auth';
import {
  awalMinggu,
  hariBulan,
  labelRentang,
  mingguDari,
  ringkasShift,
  tanggalKini,
} from './jadwal';

const kini = tanggalKini();

const pagi = {
  tanggal: kini, kode: 'PAGI', nama: 'Pagi', warna: '#8B6914',
  mulai: '08:00', selesai: '16:00', blok: [], libur: false,
};
const split = {
  tanggal: kini, kode: 'SPLIT', nama: 'Split', warna: '#4262ff',
  mulai: '11:00', selesai: '23:00',
  blok: [{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }],
  libur: false,
};
const off = {
  tanggal: kini, kode: 'OFF', nama: 'OFF', warna: '#7A756B',
  mulai: '', selesai: '', blok: [], libur: true,
};

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

function pasangMock(sel: unknown[]) {
  global.fetch = vi.fn(async (url: string) => {
    const u = new URL(String(url));
    if (u.pathname.endsWith('/hris/me/jadwal')) {
      const dari = u.searchParams.get('dari') ?? '';
      const sampai = u.searchParams.get('sampai') ?? '';
      return json((sel as { tanggal: string }[]).filter((s) => s.tanggal >= dari && s.tanggal <= sampai));
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'unknown' } }), { status: 500 });
  }) as never;
}

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Jadwal />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('jadwal helpers', () => {
  it('minggu mulai Senin, hari Minggu masuk minggu sebelumnya', () => {
    expect(awalMinggu('2026-10-21')).toBe('2026-10-19');
    expect(awalMinggu('2026-10-25')).toBe('2026-10-19');
    expect(mingguDari('2026-10-25')).toEqual([
      '2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25',
    ]);
  });

  it('jumlah hari mengikuti bulan dan tahun kabisat', () => {
    expect(hariBulan('2026-10')).toHaveLength(31);
    expect(hariBulan('2028-02')).toHaveLength(29);
  });

  it('label rentang memendekkan bulan dan tahun yang sama', () => {
    expect(labelRentang('2026-10-19', '2026-10-25')).toBe('19–25 Okt 2026');
    expect(labelRentang('2026-10-26', '2026-11-01')).toBe('26 Okt – 1 Nov 2026');
  });

  it('ringkasShift menyebut setiap blok shift SPLIT', () => {
    expect(ringkasShift(pagi)).toBe('Pagi 08:00–16:00');
    expect(ringkasShift(split)).toBe('Split 11:00–15:00, 18:00–23:00');
  });
});

describe('Jadwal', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('shift biasa: nama, jam, dan hari ini ditandai', async () => {
    pasangMock([pagi]);
    tampil();
    const nama = await screen.findByText('Pagi');
    const baris = nama.closest('li');
    expect(baris).not.toBeNull();
    expect(within(baris as HTMLElement).getByText('08:00–16:00')).toBeTruthy();
    expect(within(baris as HTMLElement).getByText('Hari ini')).toBeTruthy();
    expect(baris?.getAttribute('aria-current')).toBe('date');
  });

  it('shift berblok: setiap blok tampil terpisah', async () => {
    pasangMock([split]);
    tampil();
    const nama = await screen.findByText('Split');
    const baris = nama.closest('li') as HTMLElement;
    expect(within(baris).getByText('Blok 1: 11:00–15:00')).toBeTruthy();
    expect(within(baris).getByText('Blok 2: 18:00–23:00')).toBeTruthy();
    expect(within(baris).queryByText('11:00–23:00')).toBeNull();
  });

  it('libur berbeda dari sel kosong', async () => {
    pasangMock([off]);
    tampil();
    const libur = await screen.findByText('Libur');
    const baris = libur.closest('li') as HTMLElement;
    expect(within(baris).getByText('OFF')).toBeTruthy();
    expect(within(baris).queryByText('Belum dijadwalkan')).toBeNull();
    // The other six days of the week stay explicitly empty.
    expect(screen.getAllByText('Belum dijadwalkan')).toHaveLength(6);
  });

  it('tampilan bulan: sel hari terpilih membuka rinciannya', async () => {
    pasangMock([pagi]);
    tampil();
    await screen.findByText('Pagi');
    fireEvent.click(screen.getByRole('tab', { name: 'Bulanan' }));
    const kisi = await screen.findByRole('group', { name: /^Jadwal / });
    expect(within(kisi).getByRole('button', { name: /: Pagi 08:00–16:00$/ })).toBeTruthy();
    const kosong = within(kisi).getAllByRole('button', { name: /belum dijadwalkan$/ })[0] as HTMLElement;
    fireEvent.click(kosong);
    const rincian = screen.getByRole('region', { name: 'Rincian hari terpilih' });
    await waitFor(() => expect(within(rincian).getByText('Belum dijadwalkan')).toBeTruthy());
  });
});
