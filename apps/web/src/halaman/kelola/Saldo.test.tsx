import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import type { ImporMutasiHasil } from '@laksamana/api';
import { PenyediaAuth } from '../../lib/auth';
import { hariIniWib } from '../../lib/tanggal-wib';
import { Saldo } from './Saldo';

// ESM namespaces cannot be spied on; wrap the real module instead.
vi.mock('xlsx', async (impor) => {
  const asli = await impor<typeof import('xlsx')>();
  return { ...asli, writeFile: vi.fn(), utils: { ...asli.utils, book_append_sheet: vi.fn(asli.utils.book_append_sheet) } };
});

function tanggalGeser(hari: number): string {
  const d = new Date(`${hariIniWib()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

// Ayu's PH expires in 5 days (inside the 14-day window); Bima's has none.
const daftar = [
  {
    user_id: 'u-ayu',
    nama: 'Ayu',
    PH: { saldo: 2, hangus_dekat: [{ id: 'h1', sisa: 1, kedaluwarsa: tanggalGeser(5), tanggal: '2026-08-05' }] },
    CUTI: { saldo: 8, jatah_tahunan: 12 },
  },
  {
    user_id: 'u-bima',
    nama: 'Bima',
    PH: { saldo: 0, hangus_dekat: [] },
    CUTI: { saldo: 5, jatah_tahunan: 12 },
  },
];

type OpsiMount = {
  roster?: { id: string; nama: string; divisi: string }[];
  roster403?: boolean;
  lingkup?: string;
  baris?: typeof daftar;
  daftarGagal?: boolean;
  adjustGalat?: { sisa: number; butuh: number };
  jumlahMutasi?: number;
  koreksiGalat?: { status?: number; code: string; message: string };
  imporHasil?: ImporMutasiHasil;
};

function mutasiBanyak(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(2026, 0, 1 + i);
    const t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { id: `mx-${i}`, tanggal: t, jenis: i % 2 === 0 ? 'PH' : 'CUTI', delta: 1, sumber: 'JATAH', catatan: '', kedaluwarsa: null };
  });
}

function panggilan(): string[] {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
}

// Stands in for the server, which now filters, sorts and pages the balances.
function jawabSaldo(url: string, semua: typeof daftar, roster: { id: string; divisi: string }[]) {
  const q = new URL(url, 'http://x').searchParams;
  const hariBatas = tanggalGeser(14);
  const hangus = (r: (typeof daftar)[number]) => r.PH.hangus_dekat.some((h) => h.kedaluwarsa >= hariIniWib() && h.kedaluwarsa <= hariBatas);
  const dengan = semua.map((r) => ({ ...r, divisi: roster.find((p) => p.id === r.user_id)?.divisi ?? '' }));
  const cari = (q.get('q') ?? '').toLowerCase();
  const baris = dengan.filter((r) => `${r.nama} ${r.user_id}`.toLowerCase().includes(cari)
    && (!q.get('divisi') || r.divisi === q.get('divisi')) && (!q.get('hangus') || hangus(r)));
  if (!q.get('page')) return { data: baris };
  const page = Number(q.get('page'));
  const per = Number(q.get('per_page'));
  return {
    data: baris.slice((page - 1) * per, page * per),
    meta: {
      total: baris.length, page, per_page: per,
      ringkasan: { orang: dengan.length, cuti: dengan.reduce((n, r) => n + r.CUTI.saldo, 0), ph: dengan.reduce((n, r) => n + r.PH.saldo, 0), hangus: dengan.filter(hangus).length },
      divisi: [...new Set(dengan.map((r) => r.divisi).filter(Boolean))].sort(),
    },
  };
}

function mount(atur: OpsiMount = {}) {
  const roster = atur.roster ?? [
    { id: 'u-ayu', nama: 'Ayu', divisi: 'Dapur' },
    { id: 'u-bima', nama: 'Bima', divisi: 'Bar' },
  ];
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/hris/me/today')) {
      return new Response(JSON.stringify({ data: { lingkup: atur.lingkup ?? 'semua', tgl: hariIniWib(), perhatian: [] } }));
    }
    if (url.includes('/hris/pengguna')) {
      if (atur.roster403) {
        return new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Akses ditolak' } }), { status: 403 });
      }
      return new Response(JSON.stringify({ data: { pengguna: roster } }));
    }
    if (url.includes('/hris/balances/mutations')) {
      const mutasi = atur.jumlahMutasi
        ? mutasiBanyak(atur.jumlahMutasi)
        : [
            { id: 'm1', tanggal: '2026-10-01', jenis: 'PH', delta: 1, sumber: 'JADWAL_LAMA x', catatan: '', kedaluwarsa: '2026-11-05' },
            { id: 'm2', tanggal: '2026-10-02', jenis: 'CUTI', delta: -1, sumber: 'PENGAJUAN y', catatan: 'acara', kedaluwarsa: null },
          ];
      return new Response(JSON.stringify({ data: { user_id: 'u-ayu', nama: 'Ayu', mutasi } }));
    }
    if (url.includes('/hris/balances/adjust')) {
      if (atur.adjustGalat) {
        return new Response(
          JSON.stringify({
            error: { code: 'saldo_kurang', message: 'Kurang.', details: { sisa: atur.adjustGalat.sisa, butuh: atur.adjustGalat.butuh } },
          }),
          { status: 422 },
        );
      }
      return new Response(JSON.stringify({ data: daftar[0] }));
    }
    if (url.includes('/hris/balances/koreksi-kedaluwarsa')) {
      if (atur.koreksiGalat) {
        return new Response(
          JSON.stringify({ error: { code: atur.koreksiGalat.code, message: atur.koreksiGalat.message } }),
          { status: atur.koreksiGalat.status ?? 422 },
        );
      }
      return new Response(JSON.stringify({ data: { mutasi_id: 'm1' } }));
    }
    if (url.includes('/hris/balances/import')) {
      const hasil = atur.imporHasil ?? { dibuat: 1, dilewati: 0, galat: [], coba: true };
      return new Response(JSON.stringify({ data: hasil }));
    }
    if (url.includes('/hris/balances')) {
      if (atur.daftarGagal) {
        return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Rusak' } }), { status: 500 });
      }
      return new Response(JSON.stringify(jawabSaldo(url, atur.baris ?? daftar, roster)));
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Unknown' } }), { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><Saldo /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

async function bukaRiwayat(nama = 'Ayu') {
  fireEvent.click(await screen.findByRole('button', { name: `Lihat riwayat ${nama}` }));
  return await screen.findByRole('dialog', { name: nama });
}

async function bukaMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'Menu lainnya' }));
  return await screen.findByRole('menu');
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Saldo kelola', () => {
  it('HR memuat daftar dengan satu request saldo (?semua=1), tanpa fan-out per orang', async () => {
    mount();
    await screen.findByText('Ayu');
    const saldo = panggilan().filter((u) => u.includes('/hris/balances') && !u.includes('mutations'));
    expect(saldo).toHaveLength(1);
    expect(saldo[0]).toContain('/hris/balances?semua=1');
    expect(saldo.some((u) => u.includes('?user='))).toBe(false);
  });

  it('Kepala Divisi memuat /hris/balances tanpa parameter dan tanpa tombol tulis', async () => {
    mount({ lingkup: 'divisi' });
    await screen.findByText('Ayu');
    const saldo = panggilan().filter((u) => u.includes('/hris/balances') && !u.includes('mutations'));
    expect(saldo).toHaveLength(1);
    expect(saldo[0]).not.toContain('semua=1');
    expect(screen.queryByRole('button', { name: 'Sesuaikan saldo' })).toBeNull();
    await bukaMenu();
    expect(screen.queryByRole('menuitem', { name: 'Impor saldo' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await bukaRiwayat();
    expect(screen.queryByRole('button', { name: 'Koreksi kedaluwarsa' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sesuaikan saldo' })).toBeNull();
  });

  it('menampilkan kartu ringkasan dan jumlah orang dengan PH hangus ≤14 hari', async () => {
    mount();
    await screen.findByText('Ayu');
    const ringkasan = screen.getByRole('region', { name: 'Ringkasan saldo' });
    expect(within(ringkasan).getByText('Sisa cuti').nextElementSibling?.textContent).toContain('13');
    expect(within(ringkasan).getByText('Sisa PH').nextElementSibling?.textContent).toContain('2');
    expect(within(ringkasan).getByRole('button', { name: /PH hangus ≤14 hari/ }).textContent).toContain('1');
  });

  it('kartu hangus dan toggle "PH akan hangus" memfilter ke orang tersebut', async () => {
    mount();
    await screen.findByText('Bima');
    fireEvent.click(screen.getByRole('button', { name: /PH hangus ≤14 hari/ }));
    await waitFor(() => expect(screen.queryByText('Bima')).toBeNull());
    expect(screen.getByText('Ayu')).toBeTruthy();
    expect(screen.getByText('1–1 dari 1 orang')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /PH hangus ≤14 hari/ }));
    expect(await screen.findByText('Bima')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'PH akan hangus' }));
    await waitFor(() => expect(screen.queryByText('Bima')).toBeNull());
  });

  it('mencari nama dan memfilter divisi', async () => {
    mount();
    await screen.findByText('Bima');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cari nama' }), { target: { value: 'bim' } });
    await waitFor(() => expect(screen.queryByText('Ayu')).toBeNull());
    expect(screen.getByText('1–1 dari 1 orang')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cari nama' }), { target: { value: 'zzz' } });
    expect(await screen.findByText('Tidak ada orang yang cocok dengan filter.')).toBeTruthy();
  });

  it('klik baris membuka panel riwayat dan memuat mutasi hanya saat itu', async () => {
    mount();
    await screen.findByText('Ayu');
    expect(panggilan().some((u) => u.includes('/hris/balances/mutations'))).toBe(false);
    const panel = await bukaRiwayat();
    expect((await within(panel).findAllByText(/hangus 2026-11-05/)).length).toBeGreaterThan(0);
    expect(panggilan().filter((u) => u.includes('/hris/balances/mutations'))).toHaveLength(1);
    expect(panggilan().filter((u) => u.includes('mutations'))[0]).toContain('user=u-ayu');
    expect(within(panel).getByRole('region', { name: 'Ringkasan saldo' }).textContent).toContain('8');
  });

  it('tidak ada tombol "Lihat riwayat" per baris; baris itu sendiri yang dapat diklik', async () => {
    mount();
    await screen.findByText('Ayu');
    expect(screen.queryByRole('button', { name: 'Lihat riwayat' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Lihat riwayat / })).toHaveLength(2);
  });

  it('desktop: tabel padat dengan klik pada baris membuka panel', async () => {
    const asli = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
    });
    try {
      mount();
      await screen.findByText('Ayu');
      const tabel = screen.getByRole('table');
      expect(within(tabel).getAllByRole('row')).toHaveLength(3);
      expect(within(tabel).getByText('Dapur')).toBeTruthy();
      expect(within(tabel).getByText(/Hangus 5 hari lagi/)).toBeTruthy();
      fireEvent.click(within(tabel).getAllByRole('row')[2]!);
      expect(await screen.findByRole('dialog', { name: 'Bima' })).toBeTruthy();
    } finally {
      if (asli) Object.defineProperty(window, 'matchMedia', asli);
      else delete (window as unknown as Record<string, unknown>).matchMedia;
    }
  });

  it('HP: satu baris ringkas per orang tanpa tabel', async () => {
    mount();
    await screen.findByText('Ayu');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('cuti 8/12 · PH 2')).toBeTruthy();
    expect(screen.getByText('Hangus 5 hari lagi')).toBeTruthy();
  });

  it('filter jenis di panel menyaring mutasi', async () => {
    mount();
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    await within(panel).findByText(/JADWAL_LAMA/);
    expect(within(panel).getByText(/PENGAJUAN/)).toBeTruthy();
    fireEvent.click(within(panel).getByRole('radio', { name: 'PH' }));
    await waitFor(() => expect(within(panel).queryByText(/PENGAJUAN/)).toBeNull());
    expect(within(panel).getByText(/JADWAL_LAMA/)).toBeTruthy();
  });

  it('sesuaikan dari panel memakai formulir pra-isi orang itu dan POST adjust', async () => {
    mount();
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    fireEvent.click(within(panel).getByRole('button', { name: 'Sesuaikan saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    // The picker fills in once the directory arrives.
    await waitFor(() => expect((within(dialog).getByRole('combobox', { name: /id user/i }) as HTMLInputElement).value).toMatch(/Ayu/));
    fireEvent.change(within(dialog).getByLabelText(/delta/i), { target: { value: '2' } });
    fireEvent.change(within(dialog).getByLabelText(/catatan/i), { target: { value: 'koreksi uji' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await screen.findByText('Saldo disesuaikan.')).toBeTruthy();
    const adjust = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).includes('/hris/balances/adjust'));
    expect(adjust).toHaveLength(1);
    expect(JSON.parse(String(adjust[0]?.[1]?.body ?? '{}'))).toMatchObject({ user: 'u-ayu', jenis: 'CUTI', delta: 2, catatan: 'koreksi uji' });
    await waitFor(() => expect(panggilan().filter((u) => u.includes('/hris/balances?semua=1')).length).toBeGreaterThan(1));
  });

  it('menolak delta di luar ±365 sebelum POST', async () => {
    mount();
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    const delta = await screen.findByLabelText(/Delta/i);
    fireEvent.change(delta, { target: { value: '400' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(panggilan().some((u) => u.includes('/hris/balances/adjust'))).toBe(false);
  });

  it('adjust yang overdraft menampilkan sisa dan butuh dari server', async () => {
    mount({ adjustGalat: { sisa: 2, butuh: 5 } });
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    fireEvent.click(within(panel).getByRole('button', { name: 'Sesuaikan saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    fireEvent.change(within(dialog).getByLabelText(/delta/i), { target: { value: '-10' } });
    fireEvent.change(within(dialog).getByLabelText(/catatan/i), { target: { value: 'koreksi uji' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await within(dialog).findByText('Saldo tidak cukup: sisa 2, butuh 5.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Sesuaikan saldo' })).toBeTruthy();
  });

  it('tutup membuang draf: buka ulang dengan formulir bersih', async () => {
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    let dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/delta/i), { target: { value: '5' } });
    fireEvent.change(within(dialog).getByLabelText(/catatan/i), { target: { value: 'draf lama' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^batal$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sesuaikan saldo' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    expect((within(dialog).getByLabelText(/delta/i) as HTMLInputElement).value).toBe('');
    expect((within(dialog).getByLabelText(/catatan/i) as HTMLInputElement).value).toBe('');
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('ekspor XLSX dari menu: dua sheet, ringkasan daftar tanpa cakupan', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    const writeFile = vi.mocked(XLSX.writeFile);
    addSheet.mockClear();
    writeFile.mockClear();
    mount();
    await screen.findByText('Ayu');
    await bukaMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(2));
    expect(addSheet.mock.calls.map((c) => c[2])).toEqual(['Ringkasan', 'Keterangan']);
    const ringkasan = XLSX.utils.sheet_to_json(addSheet.mock.calls[0]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(ringkasan).toContainEqual(expect.objectContaining({ user_id: 'u-ayu', ph_saldo: 2 }));
    const keterangan = XLSX.utils.sheet_to_json(addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(keterangan.some((k) => k.kode === 'cakupan')).toBe(false);
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    expect(String(writeFile.mock.calls[0]?.[1])).toMatch(/^saldo-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it('ekspor dari panel = riwayat orang itu dengan identitas dan nama berkas lingkup', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    const writeFile = vi.mocked(XLSX.writeFile);
    addSheet.mockClear();
    writeFile.mockClear();
    mount();
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    await within(panel).findByText(/JADWAL_LAMA/);
    fireEvent.click(within(panel).getByRole('button', { name: 'Ekspor riwayat' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    expect(addSheet.mock.calls.map((c) => c[2])).toEqual(['Ringkasan', 'Riwayat-u-ayu', 'Keterangan']);
    const ringkasan = XLSX.utils.sheet_to_json<Record<string, unknown>>(addSheet.mock.calls[0]?.[1] as XLSX.WorkSheet);
    expect(ringkasan).toHaveLength(1);
    const riwayat = XLSX.utils.sheet_to_json<Record<string, unknown>>(addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet);
    expect(riwayat[0]).toMatchObject({ user_id: 'u-ayu', nama: 'Ayu' });
    expect(riwayat).toContainEqual(expect.objectContaining({ tanggal: '2026-10-01', delta: 1 }));
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    expect(String(writeFile.mock.calls[0]?.[1])).toMatch(/saldo-\d{4}-\d{2}-\d{2}-u-ayu\.xlsx/);
  });

  it('membatasi riwayat 200 terbaru dengan label dan ekspor yang sama', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    addSheet.mockClear();
    mount({ jumlahMutasi: 250 });
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    expect(await within(panel).findByText('Menampilkan 200 terbaru dari 250 mutasi.')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Ekspor riwayat' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    const barisEkspor = XLSX.utils.sheet_to_json<Record<string, unknown>>(addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet);
    expect(barisEkspor).toHaveLength(200);
    expect(barisEkspor[0]).toMatchObject({ tanggal: '2026-09-07' });
  });

  it('status akses ditolak bila saldo 403', async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/hris/me/today')) return new Response(JSON.stringify({ data: { lingkup: 'divisi', tgl: '2026-11-17', perhatian: [] } }));
      return new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Akses ditolak' } }), { status: 403 });
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><Saldo /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    expect(await screen.findByText('Tidak punya akses daftar orang.')).toBeTruthy();
  });

  it('daftar yang gagal dimuat menampilkan galat, bukan baris nol', async () => {
    mount({ daftarGagal: true });
    expect(await screen.findByText('Gagal memuat saldo.')).toBeTruthy();
    expect(screen.queryByText('Belum ada saldo yang tercatat.')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Lihat riwayat / })).toHaveLength(0);
  });

  it('koreksi kedaluwarsa sukses mengirim mutasi_id lalu refetch', async () => {
    mount();
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    fireEvent.click((await within(panel).findAllByRole('button', { name: 'Koreksi kedaluwarsa' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Koreksi kedaluwarsa' });
    fireEvent.change(within(dialog).getByLabelText(/catatan/i), { target: { value: 'ralat tanggal' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan koreksi' }));
    expect(await screen.findByText('Kedaluwarsa diperbarui.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Koreksi kedaluwarsa' })).toBeNull());
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const koreksi = calls.filter((c) => String(c[0]).includes('/hris/balances/koreksi-kedaluwarsa'));
    expect(koreksi).toHaveLength(1);
    expect(JSON.parse(String(koreksi[0]?.[1]?.body ?? '{}'))).toMatchObject({ mutasi_id: 'm1', catatan: 'ralat tanggal' });
    await waitFor(() => expect(panggilan().filter((u) => u.includes('/hris/balances/mutations')).length).toBeGreaterThan(1));
  });

  it('koreksi 422 menampilkan pesan server dan dialog tetap terbuka', async () => {
    mount({ koreksiGalat: { code: 'fifo_reorder', message: 'Urut FIFO berubah, muat ulang riwayat.' } });
    await screen.findByText('Ayu');
    const panel = await bukaRiwayat();
    fireEvent.click((await within(panel).findAllByRole('button', { name: 'Koreksi kedaluwarsa' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Koreksi kedaluwarsa' });
    fireEvent.change(within(dialog).getByLabelText(/catatan/i), { target: { value: 'ralat tanggal' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan koreksi' }));
    expect(await within(dialog).findByText('Urut FIFO berubah, muat ulang riwayat.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Koreksi kedaluwarsa' })).toBeTruthy();
  });

  it('impor dry-run dari menu menampilkan hasil tanpa menulis ulang', async () => {
    mount({ imporHasil: { dibuat: 2, dilewati: 1, galat: [{ baris: 3, pesan: 'User tak dikenal' }], coba: true } });
    await screen.findByText('Ayu');
    await bukaMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Impor saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Impor saldo' });
    fireEvent.change(within(dialog).getByLabelText(/data json/i), {
      target: { value: '[{"user":"u-ayu","jenis":"PH","jumlah":1,"tanggal":"2026-10-01"}]' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pratinjau' }));
    expect(await within(dialog).findByText(/Dibuat 2 · Dilewati 1/)).toBeTruthy();
    expect(await within(dialog).findByText('User tak dikenal')).toBeTruthy();
    const impor = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).includes('/hris/balances/import'));
    expect(impor).toHaveLength(1);
    expect(JSON.parse(String(impor[0]?.[1]?.body ?? '{}'))).toMatchObject({ coba: true });
  });

  it('impor JSON rusak menampilkan validasi tanpa POST', async () => {
    mount();
    await screen.findByText('Ayu');
    await bukaMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Impor saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Impor saldo' });
    fireEvent.change(within(dialog).getByLabelText(/data json/i), { target: { value: '{bukan json' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pratinjau' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(panggilan().filter((u) => u.includes('/hris/balances/import'))).toHaveLength(0);
  });
});
