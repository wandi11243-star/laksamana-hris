import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Pengajuan } from './Pengajuan';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';

vi.mock('../lib/api', () => ({
  ApiError: class extends Error {
    code = '';
    status = 0;
  },
  klien: { get: vi.fn(), post: vi.fn(), del: vi.fn() },
  sesiMati: () => false,
}));

const daftarIzin = [
  {
    id: 'p1', user_id: 'u-1', nama: 'Kru Uji', jenis: 'IZIN', tgl_mulai: '2026-10-28', tgl_selesai: '2026-10-28',
    hari: 1, alasan: 'Sakit', ada_lampiran: false, lampiran_nama: null, lampiran_url: null, status: 'MENUNGGU',
    head_oleh: '', head_nota: '', hrd_oleh: '', hrd_nota: '', berubah: 1,
  },
];

const shiftMaster = [
  { kode: 'PAGI', nama: 'Pagi', warna: '#fff', mulai: '08:00', selesai: '17:00', blok: [{ mulai: '08:00', selesai: '17:00' }], libur: false, divisi: [], aktif: true, urutan: 1, terkunci: false },
  { kode: 'MALAM', nama: 'Malam', warna: '#000', mulai: '20:00', selesai: '05:00', blok: [{ mulai: '20:00', selesai: '05:00' }], libur: false, divisi: [], aktif: true, urutan: 2, terkunci: false },
];

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/pengajuan']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Pengajuan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Pengajuan empat jenis', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('grid jenis memisahkan form cuti dan izin', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      return Promise.resolve(daftarIzin);
    });
    tampil();

    for (const label of ['Izin tidak masuk', 'Cuti', 'Libur pengganti', 'Ubah shift', 'Koreksi absen']) {
      expect(await screen.findByRole('button', { name: label })).toBeTruthy();
    }
    // Default IZIN: butuh bukti foto.
    expect(screen.getByRole('button', { name: /foto bukti/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cuti' }));
    expect(await screen.findByRole('heading', { name: 'Cuti' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /foto bukti/i })).toBeNull();
  });

  it('form ubah shift menampilkan konteks jadwal dan mengirim sekali', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      if (String(url).startsWith('/hris/tim/roster')) {
        return Promise.resolve({
          dari: '2026-10-26', sampai: '2026-10-26', divisi: 'bar', masalah: [],
          hari: [{
            tanggal: '2026-10-26',
            kru: [{
              user_id: 'u-1', nama: 'Kru Uji', jabatan: null, divisi: { kode: 'bar', nama: 'Bar' },
              milik_sendiri: true, status: 'Dijadwalkan',
              shift: { kode: 'PAGI', nama: 'Pagi', warna: '#fff', mulai: '08:00', selesai: '17:00', lintas_hari: false, blok: [], libur: false },
            }],
            jumlah: { dijadwalkan: 1, tidak_masuk: 0, belum_diatur: 0 },
          }],
        });
      }
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();

    fireEvent.click(await screen.findByRole('button', { name: 'Ubah shift' }));
    expect(await screen.findByText(/shift tujuan/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/tanggal kerja/i), { target: { value: '2026-10-26' } });
    expect(await screen.findByText(/shift saat ini/i)).toBeTruthy();
    expect(screen.getByText(/Pagi \(PAGI\)/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/shift tujuan/i), { target: { value: 'MALAM' } });
    const pratinjau = screen.getByRole('region', { name: /pratinjau perubahan shift/i });
    expect(pratinjau.textContent).toContain('Pagi (PAGI) · 08:00–17:00');
    expect(pratinjau.textContent).toContain('Malam (MALAM) · 20:00–05:00 +1 hari');
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Acara keluarga' } });
    const tombol = screen.getByRole('button', { name: /kirim ubah shift/i });
    fireEvent.click(tombol);
    fireEvent.click(tombol);
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/tim/ubah-shift');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ tanggal_kerja: '2026-10-26', shift_baru: 'MALAM', alasan: 'Acara keluarga' });
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
    expect(await screen.findByText(/pengajuan terkirim/i)).toBeTruthy();
  });

  it('riwayat bisa disaring jenis dan status', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/ubah-shift')) {
        return Promise.resolve([{
          id: 'u1', user_id: 'u-1', nama: 'Kru Uji', tanggal_kerja: '2026-10-27',
          status: 'APPLYING', alasan: 'x',
          diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: 'Head', diputus_at: 2,
          catatan: null, berubah: 2,
          shift_lama: { kode: 'PAGI', nama: 'Pagi', mulai: '08:00', selesai: '17:00', blok: [], libur: false, m: '', s: '', n: '' },
          shift_baru: { kode: 'MALAM', nama: 'Malam', mulai: '20:00', selesai: '05:00', blok: [], libur: false, m: '', s: '', n: '' },
          terkini: null, konflik: false,
        }]);
      }
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve([]);
      return Promise.resolve(daftarIzin);
    });
    tampil();
    await screen.findByText(/sakit/i);

    fireEvent.change(screen.getByRole('combobox', { name: 'Jenis' }), { target: { value: 'UBAH_SHIFT' } });
    expect(await screen.findByText(/PAGI → MALAM/)).toBeTruthy();
    expect(screen.getAllByText('Sedang diterapkan').length).toBeGreaterThan(0);
    const barisShift = screen.getByText(/PAGI → MALAM/).closest('li');
    expect(barisShift).not.toBeNull();
    expect(within(barisShift as HTMLElement).queryByRole('button', { name: 'Batalkan' })).toBeNull();
    expect(screen.queryByText(/sakit/i)).toBeNull();

    fireEvent.change(screen.getByRole('combobox', { name: 'Jenis' }), { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'MENUNGGU' } });
    expect(await screen.findByText(/sakit/i)).toBeTruthy();
    expect(screen.queryByText(/PAGI → MALAM/)).toBeNull();

    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'APPLYING' } });
    expect(await screen.findByText(/PAGI → MALAM/)).toBeTruthy();
  });

  it('form koreksi absen mengirim tanggal, arah, jam sekali', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/koreksi-absen')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve(shiftMaster);
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();

    fireEvent.click(await screen.findByRole('button', { name: 'Koreksi absen' }));
    expect(await screen.findByText(/maksimal 7 hari ke belakang/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/tanggal kerja/i), { target: { value: '2026-10-25' } });
    fireEvent.change(screen.getByLabelText(/arah yang hilang/i), { target: { value: 'PULANG' } });
    fireEvent.change(screen.getByLabelText(/jam \(wib\)/i), { target: { value: '18:05' } });
    fireEvent.change(screen.getByLabelText(/^alasan/i), { target: { value: 'Lupa clock-out' } });
    const tombol = screen.getByRole('button', { name: /kirim koreksi/i });
    fireEvent.click(tombol);
    fireEvent.click(tombol);
    await waitFor(() => expect(kirim).toHaveBeenCalledTimes(1));
    expect(kirim.mock.calls[0]?.[0]).toBe('/hris/tim/koreksi-absen');
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({
      tanggal_kerja: '2026-10-25', arah: 'PULANG', jam: '18:05', alasan: 'Lupa clock-out',
    });
    expect(typeof kirim.mock.calls[0]?.[1]?.idempotency_key).toBe('string');
    expect(await screen.findByText(/koreksi terkirim/i)).toBeTruthy();
  });

  it('riwayat koreksi tampil dan bisa dibatalkan saat menunggu', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/balances')) return Promise.resolve({ PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 12, jatah_tahunan: 12 } });
      if (String(url).startsWith('/hris/tim/koreksi-absen')) {
        return Promise.resolve([{
          id: 'k1', user_id: 'u-1', nama: 'Kru Uji', divisi: null, tanggal_kerja: '2026-10-25',
          arah: 'PULANG', jam: '18:05', status: 'MENUNGGU', alasan: 'Lupa',
          diajukan_oleh: 'Kru Uji', diajukan_at: 1, diputus_oleh: null, diputus_at: null,
          catatan: null, berubah: 3,
        }]);
      }
      if (String(url).startsWith('/hris/tim/ubah-shift')) return Promise.resolve([]);
      if (String(url).startsWith('/hris/kelola/shift')) return Promise.resolve([]);
      return Promise.resolve(daftarIzin);
    });
    kirim.mockResolvedValue({});
    tampil();

    fireEvent.change(screen.getByRole('combobox', { name: 'Jenis' }), { target: { value: 'KOREKSI_ABSEN' } });
    expect(await screen.findByText(/Pulang 18:05/)).toBeTruthy();

    const baris = screen.getByText(/Pulang 18:05/).closest('li');
    expect(baris).not.toBeNull();
    fireEvent.click(within(baris as HTMLElement).getByRole('button', { name: 'Batalkan' }));
    await waitFor(() => expect(kirim).toHaveBeenCalledWith('/hris/tim/koreksi-absen/k1/batal', { berubah: 3 }));
  });
});
