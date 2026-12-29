import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RiwayatRoster } from './RiwayatRoster';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';
import { galat } from '../../lib/test-galat';

vi.mock('../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), halaman: vi.fn() },
    sesiMati: () => false,
  };
});

const halaman = {
  data: {
    event: [{
      id: 'e1', waktu: 1760000000000, aktor: 'HR Uji', sumber: 'EDIT_MANUAL', user_id: 'u-9', nama: 'Kru Uji',
      divisi_kode: 'bar', divisi_nama: 'Bar', tanggal_kerja: '2026-10-26',
      sel_lama: { kode: 'PAGI', nama: 'Pagi', blok: [], libur: false, m: '08:00', s: '17:00', n: '' },
      sel_baru: { kode: 'MALAM', nama: 'Malam', mulai: '20:00', selesai: '05:00', blok: [], libur: false, m: '', s: '', n: '' },
      ref_pengajuan_id: 'ref-123456789', diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: 'Kepala Uji', diputus_at: 2,
      catatan: 'Ubah jadwal operasional', berubah: 1,
    }],
    menunggu_hr: [{
      id: 'u1', user_id: 'u-9', nama: 'Kru Uji', divisi: { kode: 'bar', nama: 'Bar' },
      tanggal_kerja: '2026-10-27', shift_lama_kode: 'PAGI', shift_baru_kode: 'MALAM', status: 'MENUNGGU',
      diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null, berubah: 1,
    }],
  },
  meta: { total: 1, page: 1, per_page: 20 },
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'HR Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/roster']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <RiwayatRoster />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('RiwayatRoster', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan event before-after dan antrean pemutus HR', async () => {
    const hal = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    hal.mockResolvedValue(halaman);
    ambil.mockResolvedValue([]);
    tampil();

    expect(await screen.findByText(/menunggu pemutus hr/i)).toBeTruthy();
    expect(screen.getAllByText(/kru uji/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/PAGI.*MALAM|MALAM/).length).toBeGreaterThan(0);
    expect(screen.getByText(/1–1 dari 1 event/)).toBeTruthy();
    expect(screen.getAllByText(/Ubah jadwal operasional/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Kepala Uji/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/456789/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/undefined/)).toBeNull();

    fireEvent.click((await screen.findAllByRole('button', { name: /periksa/i }))[0] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /periksa ubah shift/i })).toBeTruthy();
  });

  it('filter sumber menyaring lewat query', async () => {
    const hal = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    hal.mockResolvedValue({ data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 20 } });
    ambil.mockResolvedValue([]);
    tampil();
    await screen.findByText(/belum ada perubahan/i);

    fireEvent.click(screen.getByRole('button', { name: /semua sumber/i }));
    fireEvent.click(await screen.findByRole('option', { name: /ubah shift/i }));
    await waitFor(() => {
      const panggil = hal.mock.calls.map((c) => String(c[0]));
      expect(panggil.some((u) => u.includes('sumber=UBAH_SHIFT'))).toBe(true);
    });
  });

  it('mengembalikan halaman pertama saat rentang tanggal berubah', async () => {
    const hal = klien.halaman as Mock;
    const ambil = klien.get as Mock;
    hal.mockResolvedValue({ data: { event: [halaman.data.event[0]], menunggu_hr: [] }, meta: { total: 100, page: 1, per_page: 20 } });
    ambil.mockResolvedValue([]);
    tampil();
    await screen.findAllByText(/kru uji/i);

    fireEvent.click(screen.getByRole('button', { name: /berikutnya/i }));
    await waitFor(() => expect(hal.mock.calls.some((c) => String(c[0]).includes('page=2'))).toBe(true));

    fireEvent.change(screen.getByLabelText(/tgl kerja sampai/i), { target: { value: '2026-10-31' } });
    await waitFor(() => {
      const url = String(hal.mock.calls.at(-1)?.[0]);
      expect(url).toContain('page=1');
      expect(url).toContain('tanggal_sampai=2026-10-31');
    });
  });

  it('galat daftar berkode menampilkan pesan Indonesia', async () => {
    (klien.halaman as Mock).mockRejectedValue(galat('not_found', 'Tidak ada.'));
    (klien.get as Mock).mockResolvedValue([]);
    tampil();
    expect(await screen.findByText(/data tidak ditemukan/i)).toBeTruthy();
  });
});
