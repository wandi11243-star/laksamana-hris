import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { BerandaKelola } from './Beranda';

function json(data: unknown): Response { return new Response(JSON.stringify({ data })); }

function pasangMock(tgl: string, lingkup: string, saldo?: unknown, pengajuanGagal = false) {
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup, tgl, perhatian: [] });
    if (u.endsWith('/hris/settings')) return json({ rosterHariMulai: 20 });
    if (u.includes('/hris/kelola/roster/ringkasan')) return json({ bulan: '2026-11', mulai: '2026-10-20', tenggat: '2026-11-30', terkunci: false, divisi: [
      { divisi_id: '2', divisi: 'Bar', kode: 'BAR', kepala: [], kru: 1, sel_wajib: 30, sel_terisi: 12, persen: 40, sel_kosong: 18, simpan_terakhir: null, selesai: null, peringatan: 0 },
      { divisi_id: '1', divisi: 'Dapur', kode: 'DAPUR', kepala: [], kru: 1, sel_wajib: 30, sel_terisi: 24, persen: 80, sel_kosong: 6, simpan_terakhir: null, selesai: { at: 1, oleh_id: 'u1', oleh: 'Rina' }, peringatan: 0 },
    ] });
    if (u.includes('/hris/queue')) return json([]);
    if (u.includes('/hris/requests?')) {
      return pengajuanGagal
        ? new Response(JSON.stringify({ error: { code: 'unknown', message: 'Request failed.' } }), { status: 500 })
        : json([]);
    }
    if (u.includes('/hris/kelola/koreksi-absen')) return new Response(JSON.stringify({ data: {}, meta: { total: 0, page: 1, per_page: 1, menunggu_hr: [] } }));
    if (u.includes('/hris/kelola/roster/riwayat')) return new Response(JSON.stringify({ data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 1 } }));
    if (u.includes('/hris/kelola/perubahan-profil')) return new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, per_page: 100 } }));
    if (u.endsWith('/hris/balances/me')) {
      if (saldo instanceof Response) return saldo;
      return json(saldo ?? { PH: { saldo: 0, hangus_dekat: [] }, CUTI: { saldo: 0, jatah_tahunan: 12 } });
    }
    return json([]);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><BerandaKelola /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

describe('BerandaKelola ringkasan roster', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('menampilkan ringkasan HR selama jendela pengisian', async () => {
    pasangMock('2026-10-20', 'semua');
    tampil();
    expect(await screen.findByRole('heading', { name: 'Roster November' })).toBeTruthy();
    expect(screen.getByText('1/2 Divisi selesai · tenggat 30 November')).toBeTruthy();
    expect(screen.getByText('Bar')).toBeTruthy();
  });

  it('menyembunyikan kartu setelah jendela berakhir', async () => {
    pasangMock('2026-11-08', 'semua');
    tampil();
    await screen.findByRole('heading', { name: 'Apa yang perlu saya kerjakan?' });
    expect(screen.queryByRole('heading', { name: 'Roster November' })).toBeNull();
  });

  it('tidak menampilkan kartu HR kepada Kepala Divisi', async () => {
    pasangMock('2026-10-20', 'divisi');
    tampil();
    await screen.findByRole('heading', { name: 'Apa yang perlu saya kerjakan?' });
    expect(screen.queryByRole('heading', { name: 'Roster November' })).toBeNull();
  });

  it('ringkasan roster divisi 0/0 menampilkan "Belum ada posisi"', async () => {
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', tgl: '2026-10-20', perhatian: [] });
      if (u.endsWith('/hris/settings')) return json({ rosterHariMulai: 20 });
      if (u.includes('/hris/kelola/roster/ringkasan')) return json({
        bulan: '2026-11', mulai: '2026-10-20', tenggat: '2026-11-30', terkunci: false, divisi: [
          { divisi_id: '3', divisi: 'Security', kode: 'SEC', kepala: [], kru: 0, sel_wajib: 0, sel_terisi: 0, persen: 0, sel_kosong: 0, simpan_terakhir: null, selesai: null, peringatan: 0 },
        ],
      });
      return json([]);
    }) as never;
    tampil();
    expect(await screen.findByRole('heading', { name: 'Roster November' })).toBeTruthy();
    expect(screen.getByText('Security')).toBeTruthy();
    expect(screen.getByText('Belum ada posisi')).toBeTruthy();
  });
});

function isoPlusHari(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('BerandaKelola kartu saldo', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('menampilkan PH hangus ≤14 hari dengan link ke saldo', async () => {
    pasangMock('2026-10-20', 'semua', {
      PH: { saldo: 2, hangus_dekat: [
        { id: 'h1', sisa: 1, kedaluwarsa: isoPlusHari(5), tanggal: isoPlusHari(-85) },
        { id: 'h2', sisa: 1, kedaluwarsa: isoPlusHari(60), tanggal: isoPlusHari(-30) },
      ] },
      CUTI: { saldo: 8, jatah_tahunan: 12 },
    });
    tampil();
    const kartu = await screen.findByRole('region', { name: 'Saldo perlu perhatian' });
    expect(within(kartu).getAllByText(/1 hari PH hangus/).length).toBeGreaterThan(0);
    const tautan = within(kartu).getByRole('link', { name: /Buka saldo/ });
    expect(tautan.getAttribute('href')).toBe('/kelola/saldo');
  });

  it('menyembunyikan kartu bila tidak ada yang hangus dekat', async () => {
    pasangMock('2026-10-20', 'semua', {
      PH: { saldo: 2, hangus_dekat: [{ id: 'h2', sisa: 1, kedaluwarsa: isoPlusHari(60), tanggal: isoPlusHari(-30) }] },
      CUTI: { saldo: 8, jatah_tahunan: 12 },
    });
    tampil();
    await screen.findByRole('heading', { name: 'Apa yang perlu saya kerjakan?' });
    expect(screen.queryByRole('region', { name: 'Saldo perlu perhatian' })).toBeNull();
  });

  it('tetap tampil tanpa kartu saat balances/me 403', async () => {
    pasangMock('2026-10-20', 'semua', new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Khusus HR.' } }), { status: 403 }));
    tampil();
    await screen.findByRole('heading', { name: 'Apa yang perlu saya kerjakan?' });
    expect(screen.queryByRole('region', { name: 'Saldo perlu perhatian' })).toBeNull();
  });
});

describe('BerandaKelola status keputusan', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('menyebut antrean kosong tanpa menyimpulkan semua pengajuan sudah diputus', async () => {
    pasangMock('2026-10-20', 'semua');
    tampil();
    expect((await screen.findAllByText('Tidak ada item yang menunggu keputusan.')).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Semua pengajuan' }).getAttribute('href')).toBe('/kelola/riwayat/pengajuan');
    expect(screen.queryByText(/semua sudah diputus/i)).toBeNull();
  });

  it('menyebut data belum lengkap saat sumber pengajuan gagal', async () => {
    pasangMock('2026-10-20', 'semua', undefined, true);
    tampil();
    expect(await screen.findByText('Data keputusan belum lengkap.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Cuti / izin / PH');
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.queryByText(/semua sudah diputus/i)).toBeNull();
  });
});

describe('BerandaKelola kartu gaji', () => {
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
  const minta = () => (global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));

  it.each(['2026-12-28', '2027-01-15'])('%s: periode sebelum Januari 2027 tidak ditagih', async (hari) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${hari}T05:00:00Z`) });
    pasangMock(hari, 'semua');
    tampil();
    expect(await screen.findByRole('heading', { name: 'Gaji bulanan mulai periode Januari 2027' })).toBeTruthy();
    expect(screen.queryByText('Belum disusun')).toBeNull();
    expect(minta().some((u) => u.includes('/payroll/'))).toBe(false);
  });

  it('Februari 2027: kartu periode Januari tampil', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-02T05:00:00Z') });
    pasangMock('2027-02-02', 'semua');
    tampil();
    expect(await screen.findByRole('heading', { name: 'Periode Januari 2027' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Gaji bulanan mulai periode Januari 2027' })).toBeNull();
  });
});
