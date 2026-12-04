import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Beranda } from './Beranda';
import { PenyediaAuth } from '../lib/auth';
import { queryClient } from '../lib/query';

const ringkas = {
  id: 'p1', judul: 'Catatan untuk kru', cuplikan: 'Baca jadwal minggu ini.', status: 'published',
  semua: true, divisi_ids: [], divisi_nama: [], author_id: 'u-admin', author_name: 'Ayu',
  created_at: '2026-10-22T01:00:00Z', published_at: '2026-10-22T01:00:00Z',
  updated_at: '2026-10-22T01:00:00Z', berubah: 1,
};

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }));
}

describe('Beranda announcements', () => {
  afterEach(() => {
    cleanup();
    queryClient.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps reminders under Perlu perhatian and opens a full announcement drawer', async () => {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({
        tgl: '2026-10-22', shift: null, ketukanHariIni: [], perhatian: [{ kode: 'a1', judul: 'Cek saldo', pesan: 'Saldo hampir habis.' }],
        masuk: null, pulang: null, wajahTerdaftar: false, wajahJumlah: 0, bolehKelola: false, bolehPengumuman: false,
      });
      if (u.includes('/hris/me/jadwal')) return json([]);
      if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
      if (u.endsWith('/hris/pengumuman')) return json([ringkas]);
      if (u.endsWith('/hris/pengumuman/p1')) return json({ ...ringkas, isi: 'Isi lengkap untuk seluruh kru.' });
      return json({ error: { code: 'unknown', message: 'unknown' } });
    }) as never;

    render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    expect(await screen.findByRole('region', { name: 'Perlu perhatian' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Catatan untuk kru/ }));
    expect(await screen.findByText('Isi lengkap untuk seluruh kru.')).toBeTruthy();
    expect(within(await screen.findByRole('dialog', { name: 'Catatan untuk kru' })).getByText(/Ayu ·/)).toBeTruthy();
  });

  it('puts the HRD memo right under the schedule panel and links attendance history from it', async () => {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({
        tgl: '2026-10-22', shift: null, ketukanHariIni: [], perhatian: [],
        masuk: null, pulang: null, wajahTerdaftar: false, wajahJumlah: 0, bolehKelola: false, bolehPengumuman: false,
      });
      if (u.includes('/hris/me/jadwal')) return json([]);
      if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
      if (u.endsWith('/hris/pengumuman')) return json([ringkas]);
      return json({ error: { code: 'unknown', message: 'unknown' } });
    }) as never;

    render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    const memo = await screen.findByRole('region', { name: 'Memo dari HRD' });
    const menu = screen.getByRole('navigation', { name: 'Menu kru' });
    // Memo comes before the tile menu in document order.
    expect(memo.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: /Daftar kehadiran/ }).getAttribute('href')).toBe('/riwayat');
  });

  it('HR contract and document reminders link to the filtered employee list', async () => {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({
        tgl: '2026-11-15', shift: null, ketukanHariIni: [], masuk: null, pulang: null, wajahTerdaftar: false, wajahJumlah: 0,
        bolehKelola: true, bolehPengumuman: false,
        perhatian: [
          { kode: 'kontrak_segera_habis', judul: 'Kontrak segera habis', pesan: '3 kontrak berakhir dalam 30 hari.', layar: '/kelola/karyawan?saring=kontrak', tingkat: 'penting' },
          { kode: 'dokumen_segera_habis', judul: 'Dokumen segera habis', pesan: '2 dokumen perlu diperbarui.', layar: '/kelola/karyawan?saring=dokumen', tingkat: 'info' },
        ],
      });
      if (u.includes('/hris/me/jadwal')) return json([]);
      if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
      if (u.endsWith('/hris/pengumuman')) return json([]);
      return json({ error: { code: 'unknown', message: 'unknown' } });
    }) as never;
    render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    const bagian = await screen.findByRole('region', { name: 'Perlu perhatian' });
    expect(within(bagian).getByRole('link', { name: /Kontrak segera habis/ }).getAttribute('href')).toBe('/kelola/karyawan?saring=kontrak');
    expect(within(bagian).getByRole('link', { name: /Dokumen segera habis/ }).getAttribute('href')).toBe('/kelola/karyawan?saring=dokumen');
  });

  async function tampilSisa(sisa: Record<string, unknown>) {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({
        tgl: '2026-11-15', shift: null, ketukanHariIni: [], perhatian: [],
        masuk: null, pulang: null, wajahTerdaftar: false, wajahJumlah: 0, bolehKelola: false, bolehPengumuman: false,
        sisaKemarin: { tanggal_kerja: '2026-11-14', arah: 'PULANG', blok: 1, masuk_jam: '22:04', masuk_waktu: 1, perlu_koreksi: true, ...sisa },
      });
      if (u.includes('/hris/me/jadwal')) return json([]);
      if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
      if (u.endsWith('/hris/pengumuman')) return json([]);
      return json({ error: { code: 'unknown', message: 'unknown' } });
    }) as never;
    render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    return screen.findByRole('region', { name: 'Belum clock out' });
  }

  it('locks Absen Masuk and sends Pulang to Koreksi when the open date needs a correction', async () => {
    const peringatan = await tampilSisa({});
    expect(within(peringatan).getByText('Kamu belum clock out untuk Sab, 14 Nov (masuk 22:04). Clock out dulu sebelum clock in.')).toBeTruthy();
    expect(within(peringatan).getByText(/Isi jam pulang yang sebenarnya/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Absen Masuk/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('link', { name: /Absen Masuk/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Absen Pulang/ }).getAttribute('href')).toBe('/pengajuan/koreksi?tanggal=2026-11-14&arah=PULANG&blok=1');
  });

  it('keeps the normal clock out when the shift is still running', async () => {
    const peringatan = await tampilSisa({ perlu_koreksi: false });
    expect(within(peringatan).queryByText(/Isi jam pulang yang sebenarnya/)).toBeNull();
    expect((screen.getByRole('button', { name: /Absen Masuk/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('link', { name: /Absen Pulang/ }).getAttribute('href')).toBe('/absen?arah=pulang');
  });

  it('compares a split punch with its matching block hours', async () => {
    localStorage.setItem('hris_token', 'test-token');
    localStorage.setItem('hris_nama', 'Ayu');
    const masuk = {
      id: 'masuk', user_id: 'u-ayu', nama: 'Ayu', divisi: 'Kitchen', tanggal_kerja: '2026-10-22',
      arah: 'MASUK', waktu: 1, jam: '11:00', lokasi_id: null, jarak_m: 0, dalam_area: true,
      shift_kode: 'SPLIT', shift_mulai: '11:00', shift_selesai: '15:00', lintas_hari: false,
      shift_sumber: 'BAWAAN', dalam_shift: true, blok: 1, jumlah_blok: 2, skor_wajah: null,
      wajah_ok: true, status: 'VALID', alasan_antrean: [], alasan_kru: '', diputus_oleh: '',
      diputus_at: 0, nota: '', berubah: 1, ada_foto: false, foto_url: null,
    };
    const blok = [{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }];
    const tampilkan = async (blokKini: typeof blok, snapshot: Partial<typeof masuk> = {}, targetAsal = 'SHIFT_BAWAAN', targetMenit = 240) => {
      const punch = { ...masuk, ...snapshot };
      global.fetch = vi.fn(async (url: string) => {
        const u = String(url);
        if (u.endsWith('/hris/me/today')) return json({
          tgl: '2026-10-22', shift: { kode: 'SPLIT', mulai: '11:00', selesai: '23:00', lintas_hari: false, sumber: 'BAWAAN', libur: 0, blok: blokKini },
          ketukanHariIni: [punch], masuk: punch, pulang: null, targetMenit, targetAsal, bolehPulang: '15:00',
          blokAktif: 1, wajahTerdaftar: true, wajahJumlah: 1, lokasi: [], perhatian: [], lingkup: 'kru',
        });
        if (u.includes('/hris/me/jadwal')) return json([]);
        if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
        if (u.endsWith('/hris/pengumuman')) return json([]);
        return json({ error: { code: 'unknown', message: 'unknown' } });
      }) as never;
      render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
      await screen.findByText(/Target blok pulang|Boleh pulang/);
    };

    await tampilkan(blok);
    expect(screen.queryByText(/Jadwal yang terbaca sekarang/)).toBeNull();
    expect(screen.getByText('Shift SPLIT')).toBeTruthy();
    expect(screen.getByText('Blok 1')).toBeTruthy();
    expect(screen.getByText('Blok 2')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Absen Pulang' })).toHaveAttribute('href', '/absen?arah=pulang');
    expect(screen.getByText('Absen untuk Blok 1')).toBeTruthy();
    cleanup();
    queryClient.clear();
    await tampilkan([{ mulai: '11:30', selesai: '15:00' }, blok[1]!]);
    expect(await screen.findByText(/Jadwal yang terbaca sekarang/)).toBeTruthy();
    cleanup();
    queryClient.clear();
    await tampilkan(blok, { shift_sumber: 'NONE', shift_kode: '', shift_mulai: '', shift_selesai: '' }, 'CADANGAN', 540);
    expect(await screen.findByText(/Jadwal yang terbaca sekarang/)).toBeTruthy();
    expect(screen.getByText(/9 jam sejak absen masuk/)).toBeTruthy();
    cleanup();
    queryClient.clear();
    await tampilkan([]);
    expect(await screen.findByText('Jam blok split belum diatur HR. Absen tetap tercatat.')).toBeTruthy();
  });

  describe('F12 delegation', () => {
    async function tampilWakil(today: Record<string, unknown>) {
      localStorage.setItem('hris_token', 'test-token');
      localStorage.setItem('hris_nama', 'Ayu');
      global.fetch = vi.fn(async (url: string) => {
        const u = String(url);
        if (u.endsWith('/hris/me/today')) return json({
          tgl: '2026-11-18', shift: null, ketukanHariIni: [], masuk: null, pulang: null, wajahTerdaftar: true,
          wajahJumlah: 3, bolehKelola: false, bolehPengumuman: false, lingkup: 'sendiri', perhatian: [], ...today,
        });
        if (u.includes('/hris/me/jadwal')) return json([]);
        if (u.endsWith('/hris/balances/me')) return json({ PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
        if (u.endsWith('/hris/pengumuman')) return json([]);
        return json({ error: { code: 'unknown', message: 'unknown' } });
      }) as never;
      render(<MemoryRouter><QueryClientProvider client={queryClient}><PenyediaAuth><Beranda /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
      await screen.findByRole('navigation');
    }

    it('shows the Persetujuan tile for a wakil but keeps the head-only tiles hidden', async () => {
      await tampilWakil({ mewakili: [{ divisi: 'bar', divisi_nama: 'Bar', kepala_nama: 'Arif', sampai: '2026-11-20' }] });
      expect((await screen.findByRole('link', { name: /Persetujuan/ })).getAttribute('href')).toBe('/persetujuan');
      expect(screen.queryByRole('link', { name: /Permintaan tenaga/ })).toBeNull();
    });

    it('hides the Persetujuan tile for plain crew', async () => {
      await tampilWakil({ mewakili: [] });
      expect(screen.queryByRole('link', { name: /Persetujuan/ })).toBeNull();
    });

    it('links the two delegation Perhatian codes to their layar', async () => {
      await tampilWakil({
        perhatian: [
          { kode: 'mewakili_kepala', judul: 'Kamu mewakili Arif', pesan: 'Persetujuan divisi ini masuk ke antreanmu.', layar: '/persetujuan', tingkat: 'info' },
          { kode: 'kepala_cuti_tanpa_wakil', judul: 'Kepala cuti tanpa wakil', pesan: 'Arif (Bar) cuti 18-20 Nov tanpa wakil.', layar: '/kelola/delegasi', tingkat: 'info' },
        ],
      });
      const bagian = await screen.findByRole('region', { name: 'Perlu perhatian' });
      expect(within(bagian).getByRole('link', { name: /Kamu mewakili Arif/ }).getAttribute('href')).toBe('/persetujuan');
      expect(within(bagian).getByRole('link', { name: /Kepala cuti tanpa wakil/ }).getAttribute('href')).toBe('/kelola/delegasi');
    });
  });
});
