import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RosterTim } from './RosterTim';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';
import { galat } from '../lib/test-galat';
import { formatTanggal, geserHari, tanggalKini } from './jadwal';

const HARI = tanggalKini();

vi.mock('../lib/api', async (impor) => {
  const asli = await impor<typeof import('../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn() },
    sesiMati: () => false,
  };
});

const divisi = [{ id: 'd1', kode: 'bar', nama: 'Bar', jenis: 'shift' }];

const roster = {
  dari: HARI,
  sampai: HARI,
  divisi: 'bar',
  hari: [
    {
      tanggal: HARI,
      kru: [
        {
          user_id: 'u-1', nama: 'Kru Uji', jabatan: 'Cook', divisi: { kode: 'bar', nama: 'Bar' },
          milik_sendiri: true, status: 'Dijadwalkan',
          shift: { kode: 'PAGI', nama: 'Pagi', warna: '#2f9e91', mulai: '08:00', selesai: '17:00', lintas_hari: false, blok: [{ mulai: '08:00', selesai: '17:00' }], libur: false },
        },
        {
          user_id: 'u-2', nama: 'Kru Libur', jabatan: null, divisi: { kode: 'bar', nama: 'Bar' },
          milik_sendiri: false, status: 'Tidak masuk',
          shift: null,
        },
        {
          user_id: 'u-3', nama: 'Kru Kosong', jabatan: null, divisi: { kode: 'bar', nama: 'Bar' },
          milik_sendiri: false, status: 'Belum diatur', shift: null,
        },
      ],
      jumlah: { dijadwalkan: 1, tidak_masuk: 1, belum_diatur: 1 },
    },
  ],
  masalah: [],
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/roster']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <RosterTim />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('RosterTim', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan shift berwarna lembut, label status dan kategori roster', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      return Promise.resolve(roster);
    });
    tampil();

    expect(await screen.findByRole('heading', { name: /roster tim/i })).toBeTruthy();
    expect(await screen.findByRole('group', { name: /^1 dijadwalkan, 1 tidak masuk$/i })).toBeTruthy();
    expect(screen.getAllByText(/Kru Uji/).length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: /jadwalmu hari ini/i })).toBeTruthy();
    expect(screen.getAllByText(/08:00–17:00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Kru Libur/)).toBeTruthy();
    // Unset cells stay hidden from crew; HR sees them in Kelola › Roster.
    expect(screen.queryByText(/Kru Kosong/)).toBeNull();
    expect(screen.queryByText(/belum diatur/i)).toBeNull();
    expect(screen.getAllByText('Pagi').length).toBeGreaterThan(0);
    expect(screen.getByText('Tidak dijadwalkan bekerja')).toBeTruthy();
    expect(screen.getByRole('button', { name: /kru uji/i }).getAttribute('class')).toContain('bg-yellow-light');
    expect(screen.queryByText(/belum ada jadwal kerja yang terisi/i)).toBeNull();
    // The shift name and working hours remain readable alongside the color cue.
    expect(screen.getAllByText(/08:00–17:00/).length).toBeGreaterThan(0);
  });

  it('menampilkan DW yang disetujui di divisi itu pada hari terpilih, tanpa yang tidak hadir atau divisi lain', async () => {
    const ambil = klien.get as Mock;
    const baris = (id: string, nama: string, div: string, hadir = '') => ({ id, dwId: `D${id}`, nama, divisi: div, posisi: 'Bar Helper', tgl: HARI, m: '16:00', s: '23:00', hadir });
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      if (String(url).startsWith('/dw/schedule')) return Promise.resolve({ rows: [baris('1', 'Rina DW', 'bar'), baris('2', 'Sari DW', 'kitchen'), baris('3', 'Alfa DW', 'bar', 'ALFA')] });
      return Promise.resolve(roster);
    });
    tampil();
    const bagian = await screen.findByRole('region', { name: 'Pekerja harian' });
    expect(bagian.textContent).toContain('Rina DW');
    expect(bagian.textContent).toContain('16:00–23:00');
    expect(screen.queryByText('Sari DW')).toBeNull();
    expect(screen.queryByText('Alfa DW')).toBeNull();
  });

  it('tanpa akses DW (403) tidak ada bagian Pekerja harian dan tidak ada galat', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      if (String(url).startsWith('/dw/schedule')) return Promise.reject(new Error('403'));
      return Promise.resolve(roster);
    });
    tampil();
    await screen.findByRole('group', { name: /^1 dijadwalkan, 1 tidak masuk$/i });
    expect(screen.queryByRole('region', { name: 'Pekerja harian' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('kosong menampilkan pesan yang benar, bukan nol masuk', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      return Promise.resolve({ ...roster, hari: [{ tanggal: HARI, kru: [], jumlah: { dijadwalkan: 0, tidak_masuk: 0, belum_diatur: 0 } }] });
    });
    tampil();
    expect(await screen.findByText(/belum ada jadwal kerja yang terisi/i)).toBeTruthy();
  });

  it('memilih hari di minggu baru setelah navigasi minggu', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      return Promise.resolve(roster);
    });
    tampil();
    await screen.findByRole('heading', { name: /roster tim/i });
    fireEvent.click(screen.getByRole('tab', { name: 'Minggu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Minggu depan' }));

    const pilihan = screen.getByRole('button', { name: new RegExp(`${formatTanggal(geserHari(HARI, 7))}.*dipilih`) });
    expect(pilihan.getAttribute('aria-pressed')).toBe('true');
  });

  it('detail kru membuka lembar baca-saja dan error bisa dicoba lagi', async () => {
    const ambil = klien.get as Mock;
    let gagalSekali = false;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      if (!gagalSekali) {
        gagalSekali = true;
        return Promise.reject(new Error('putus'));
      }
      return Promise.resolve(roster);
    });
    tampil();
    expect(await screen.findByText(/gagal memuat roster tim/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /coba lagi/i }));
    expect((await screen.findAllByText(/Kru Uji/)).length).toBeGreaterThan(0);

    fireEvent.click((await screen.findAllByRole('button', { name: /kru uji/i }))[0] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /shift kru uji/i })).toBeTruthy();
    expect(screen.getByText(/jadwal tim baca-saja/i)).toBeTruthy();
    expect(screen.getByText('Shift').nextElementSibling?.className).toContain('min-w-0');
    expect(screen.getByRole('button', { name: 'Tutup' })).toBeTruthy();
  });

  it('galat daftar berkode menampilkan pesan Indonesia', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      return Promise.reject(galat('not_found', 'Tidak ada.'));
    });
    tampil();
    expect(await screen.findByText(/data tidak ditemukan/i)).toBeTruthy();
  });
});
