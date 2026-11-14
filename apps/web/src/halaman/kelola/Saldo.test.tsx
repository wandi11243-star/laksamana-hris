import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import type { ImporMutasiHasil } from '@laksamana/api';
import { PenyediaAuth } from '../../lib/auth';
import { Saldo } from './Saldo';

// ESM namespaces cannot be spied on; wrap the real module instead.
vi.mock('xlsx', async (impor) => {
  const asli = await impor<typeof import('xlsx')>();
  return { ...asli, writeFile: vi.fn(), utils: { ...asli.utils, book_append_sheet: vi.fn(asli.utils.book_append_sheet) } };
});

const daftar = [
  {
    user_id: 'u-ayu',
    nama: 'Ayu',
    PH: { saldo: 2, hangus_dekat: [{ id: 'h1', sisa: 1, kedaluwarsa: '2026-11-05', tanggal: '2026-08-05' }] },
    CUTI: { saldo: 8, jatah_tahunan: 12 },
  },
  {
    user_id: 'u-bima',
    nama: 'Bima',
    PH: { saldo: 0, hangus_dekat: [] },
    CUTI: { saldo: 5, jatah_tahunan: 12 },
  },
];

function barisUntuk(id: string, nama: string) {
  const row = daftar.find((d) => d.user_id === id);
  if (row) return row;
  return { user_id: id, nama, PH: { saldo: 1, hangus_dekat: [] }, CUTI: { saldo: 6, jatah_tahunan: 12 } };
}

type OpsiMount = {
  roster?: { id: string; nama: string; divisi: string }[];
  roster403?: boolean;
  saldoGagalUntuk?: string[];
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

function mount(atur: OpsiMount = {}) {
  const roster = atur.roster ?? [
    { id: 'u-ayu', nama: 'Ayu', divisi: 'Dapur' },
    { id: 'u-bima', nama: 'Bima', divisi: 'Bar' },
  ];
  const namaDi = new Map(roster.map((p) => [p.id, p.nama]));
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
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
      return new Response(
        JSON.stringify({
          data: {
            user_id: 'u-ayu',
            nama: 'Ayu',
            mutasi,
          },
        }),
      );
    }
    if (url.includes('/hris/balances?user=')) {
      const id = new URL(url, 'http://x').searchParams.get('user') ?? '';
      if (atur.saldoGagalUntuk?.includes(id)) {
        return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Rusak' } }), { status: 500 });
      }
      return new Response(JSON.stringify({ data: [barisUntuk(id, namaDi.get(id) ?? id)] }));
    }
    if (url.includes('/hris/balances/adjust')) {
      if (atur.adjustGalat) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'saldo_kurang',
              message: 'Kurang.',
              details: { sisa: atur.adjustGalat.sisa, butuh: atur.adjustGalat.butuh },
            },
          }),
          { status: 422 },
        );
      }
      return new Response(JSON.stringify({ data: daftar[0] }));
    }
    if (url.includes('/hris/balances/koreksi-kedaluwarsa')) {
      if (atur.koreksiGalat) {
        return new Response(
          JSON.stringify({
            error: { code: atur.koreksiGalat.code, message: atur.koreksiGalat.message },
          }),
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
      return new Response(JSON.stringify({ data: daftar }));
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'Unknown' } }), { status: 500 });
  }) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><Saldo /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Saldo kelola', () => {
  it('memilih karyawan dengan ID tepat dan reset mengembalikan semua orang', async () => {
    mount({ roster: [{ id: 'u-ayu', nama: 'Ayu', divisi: 'Dapur' }, { id: 'u-ayu-dua', nama: 'Ayu Dua', divisi: 'Bar' }] });
    await screen.findByText('Ayu Dua');
    const orang = screen.getByRole('combobox', { name: 'Karyawan' });
    fireEvent.focus(orang);
    fireEvent.change(orang, { target: { value: 'Ayu' } });
    fireEvent.click(screen.getByRole('button', { name: /Buka pilihan karyawan/ }));
    fireEvent.click(await screen.findByRole('option', { name: /^Ayu(?! Dua)/ }));
    await waitFor(() => expect(screen.queryByText('Ayu Dua')).toBeNull());
    expect(screen.getByText('Total 1 orang')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hapus pilihan karyawan' }));
    expect(await screen.findByText('Ayu Dua')).toBeTruthy();
    expect(screen.getByText('Total 2 orang')).toBeTruthy();
  });

  it('membuka riwayat tanpa crash dan menampilkan kedaluwarsa', async () => {
    mount();
    await screen.findByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    expect((await screen.findAllByText(/hangus 2026-11-05/)).length).toBeGreaterThan(0);
  });

  it('satu salinan baris per orang di seluler (tanpa tabel ganda)', async () => {
    mount();
    await screen.findByText('Ayu');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Lihat riwayat' })).toHaveLength(2);
  });

  it('satu salinan baris per orang di desktop (tabel saja)', async () => {
    const asli = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
    });
    try {
      mount();
      await screen.findByText('Ayu');
      expect(screen.getByRole('table')).toBeTruthy();
      expect(screen.getAllByRole('button', { name: 'Lihat riwayat' })).toHaveLength(2);
    } finally {
      if (asli) Object.defineProperty(window, 'matchMedia', asli);
      else delete (window as unknown as Record<string, unknown>).matchMedia;
    }
  });

  it('menolak delta di luar ±365 sebelum POST', async () => {
    mount();
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    const delta = await screen.findByLabelText(/Delta/i);
    fireEvent.change(delta, { target: { value: '400' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(calls.some((u) => u.includes('/hris/balances/adjust'))).toBe(false);
  });

  it('mengekspor tiga sheet sesuai filter aktif', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    const writeFile = vi.mocked(XLSX.writeFile);
    addSheet.mockClear();
    writeFile.mockClear();
    mount();
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    expect(addSheet.mock.calls.map((c) => c[2])).toEqual(['Ringkasan', 'Riwayat', 'Keterangan']);
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
  });

  it('mengekspor isi sel ringkasan dan riwayat, bukan hanya nama sheet', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    addSheet.mockClear();
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    expect((await screen.findAllByText(/JADWAL_LAMA/)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    const ringkasan = XLSX.utils.sheet_to_json(addSheet.mock.calls[0]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(ringkasan).toContainEqual(expect.objectContaining({ user_id: 'u-ayu', ph_saldo: 2 }));
    const riwayat = XLSX.utils.sheet_to_json(addSheet.mock.calls[1]?.[1] as XLSX.WorkSheet) as Array<Record<string, unknown>>;
    expect(riwayat).toContainEqual(expect.objectContaining({ tanggal: '2026-10-01', delta: 1 }));
  });

  it('mengekspor riwayat satu user dengan identitas dan nama lingkup', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    const writeFile = vi.mocked(XLSX.writeFile);
    addSheet.mockClear();
    writeFile.mockClear();
    mount();
    await screen.findByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    expect((await screen.findAllByText(/JADWAL_LAMA/)).length).toBeGreaterThan(0);
    addSheet.mockClear();
    writeFile.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    expect(addSheet.mock.calls.map((c) => c[2])).toEqual(['Ringkasan', 'Riwayat-u-ayu', 'Keterangan']);
    const lembar = addSheet.mock.calls[1]?.[1] as Parameters<typeof XLSX.utils.sheet_to_json>[0];
    const barisEkspor = XLSX.utils.sheet_to_json<Record<string, unknown>>(lembar);
    expect(barisEkspor.length).toBeGreaterThan(0);
    expect(barisEkspor[0]).toMatchObject({ user_id: 'u-ayu', nama: 'Ayu' });
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    expect(String(writeFile.mock.calls[0]?.[1])).toMatch(/saldo-\d{4}-\d{2}-\d{2}-u-ayu\.xlsx/);
  });

  it('ekspor tanpa riwayat terpilih memakai nama file daftar penuh', async () => {
    const writeFile = vi.mocked(XLSX.writeFile);
    writeFile.mockClear();
    mount();
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(writeFile).toHaveBeenCalled());
    expect(String(writeFile.mock.calls[0]?.[1])).toMatch(/saldo-\d{4}-\d{2}-\d{2}\.xlsx/);
    expect(String(writeFile.mock.calls[0]?.[1])).not.toContain('u-ayu');
  });
  it('membatasi riwayat 200 terbaru dengan label dan ekspor yang sama', async () => {
    const addSheet = vi.mocked(XLSX.utils.book_append_sheet);
    addSheet.mockClear();
    mount({ jumlahMutasi: 250 });
    await screen.findByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    expect((await screen.findAllByText('Menampilkan 200 terbaru dari 250 mutasi.')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor XLSX' }));
    await waitFor(() => expect(addSheet).toHaveBeenCalledTimes(3));
    const lembar = addSheet.mock.calls[1]?.[1] as Parameters<typeof XLSX.utils.sheet_to_json>[0];
    const barisEkspor = XLSX.utils.sheet_to_json<Record<string, unknown>>(lembar);
    expect(barisEkspor).toHaveLength(200);
    expect(barisEkspor[0]).toMatchObject({ tanggal: '2026-09-07' });
  });
  it('menampilkan notice saat roster melebihi 100 orang', async () => {
    const roster = Array.from({ length: 101 }, (_, i) => ({ id: `u-${i}`, nama: `Orang ${i}`, divisi: 'Bar' }));
    mount({ roster });
    expect(await screen.findByText(/Persempit pencarian\./)).toBeTruthy();
    expect(await screen.findByText(/dari 101 roster/)).toBeTruthy();
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(calls.filter((u) => u.includes('/hris/balances?user='))).toHaveLength(100);
  });

  it('menyembunyikan baris yang gagal dimuat dan menawarkan coba lagi', async () => {
    mount({ saldoGagalUntuk: ['u-bima'] });
    expect(await screen.findByText(/Gagal memuat saldo 1 orang\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeTruthy();
    await screen.findByText('Ayu');
    expect(screen.queryByText('Bima')).toBeNull();
  });

  it('menampilkan status akses ditolak tanpa fetch saldo tanpa lingkup', async () => {
    mount({ roster403: true });
    expect(await screen.findByText('Tidak punya akses daftar orang.')).toBeTruthy();
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    const tanpaLingkup = calls.filter(
      (u) => u.includes('/hris/balances') && !u.includes('?user=') && !u.includes('mutations') && !u.includes('adjust'),
    );
    expect(tanpaLingkup).toEqual([]);
  });

  it('tutup membuang draf: buka ulang dengan formulir bersih', async () => {
    mount();
    await screen.findAllByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    let dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });

    // Invalid submit leaves a dialog-local error...
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await within(dialog as HTMLElement).findByRole('alert')).toBeTruthy();
    // ...typed values and the error are dropped on close...
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/delta/i), { target: { value: '5' } });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/catatan/i), { target: { value: 'draf lama' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /^batal$/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sesuaikan saldo' })).toBeNull());

    // ...so reopening starts from a clean form.
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    expect((within(dialog as HTMLElement).getByLabelText(/delta/i) as HTMLInputElement).value).toBe('');
    expect((within(dialog as HTMLElement).getByLabelText(/catatan/i) as HTMLInputElement).value).toBe('');
    expect(within(dialog as HTMLElement).queryByRole('alert')).toBeNull();
  });

  it('adjust yang overdraft menampilkan sisa dan butuh dari server', async () => {
    mount({ adjustGalat: { sisa: 2, butuh: 5 } });
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sesuaikan saldo' });
    const orang = within(dialog as HTMLElement).getByRole('combobox', { name: /id user/i });
    fireEvent.focus(orang);
    fireEvent.change(orang, { target: { value: 'Ayu' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: /Buka pilihan id user/ }));
    fireEvent.click(await screen.findByRole('option', { name: /^Ayu/ }));
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/delta/i), { target: { value: '-10' } });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/catatan/i), { target: { value: 'koreksi uji' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Simpan penyesuaian' }));
    expect(await within(dialog as HTMLElement).findByText('Saldo tidak cukup: sisa 2, butuh 5.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Sesuaikan saldo' })).toBeTruthy();
  });

  it('daftar yang gagal dimuat menampilkan galat, bukan baris nol', async () => {
    mount({ roster: [], daftarGagal: true });
    expect(await screen.findByText('Gagal memuat saldo.')).toBeTruthy();
    expect(screen.queryByText('Belum ada saldo yang tercatat.')).toBeNull();
    expect(screen.queryAllByRole('button', { name: 'Lihat riwayat' })).toHaveLength(0);
  });

  it('koreksi kedaluwarsa sukses mengirim mutasi_id lalu refetch', async () => {
    mount();
    await screen.findByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ubah kedaluwarsa' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Ubah kedaluwarsa' });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/catatan/i), { target: { value: 'ralat tanggal' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Simpan koreksi' }));
    expect(await screen.findByText('Kedaluwarsa diperbarui.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ubah kedaluwarsa' })).toBeNull());
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const koreksi = calls.filter((c) => String(c[0]).includes('/hris/balances/koreksi-kedaluwarsa'));
    expect(koreksi).toHaveLength(1);
    expect(JSON.parse(String(koreksi[0]?.[1]?.body ?? '{}'))).toMatchObject({ mutasi_id: 'm1', catatan: 'ralat tanggal' });
    expect(calls.filter((c) => String(c[0]).includes('/hris/balances/mutations')).length).toBeGreaterThan(1);
  });

  it('koreksi 422 menampilkan pesan server dan dialog tetap terbuka', async () => {
    mount({ koreksiGalat: { code: 'fifo_reorder', message: 'Urut FIFO berubah, muat ulang riwayat.' } });
    await screen.findByText('Ayu');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat riwayat' }))[0]!);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ubah kedaluwarsa' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Ubah kedaluwarsa' });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/catatan/i), { target: { value: 'ralat tanggal' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Simpan koreksi' }));
    expect(await within(dialog as HTMLElement).findByText('Urut FIFO berubah, muat ulang riwayat.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Ubah kedaluwarsa' })).toBeTruthy();
  });

  it('impor dry-run menampilkan hasil tanpa menulis ulang', async () => {
    mount({ imporHasil: { dibuat: 2, dilewati: 1, galat: [{ baris: 3, pesan: 'User tak dikenal' }], coba: true } });
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Impor saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Impor saldo' });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/data json/i), {
      target: { value: '[{"user":"u-ayu","jenis":"PH","jumlah":1,"tanggal":"2026-10-01"}]' },
    });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Pratinjau' }));
    expect(await within(dialog as HTMLElement).findByText(/Dibuat 2 · Dilewati 1/)).toBeTruthy();
    expect(await within(dialog as HTMLElement).findByText('User tak dikenal')).toBeTruthy();
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const impor = calls.filter((c) => String(c[0]).includes('/hris/balances/import'));
    expect(impor).toHaveLength(1);
    expect(JSON.parse(String(impor[0]?.[1]?.body ?? '{}'))).toMatchObject({ coba: true });
  });

  it('impor JSON rusak menampilkan validasi tanpa POST', async () => {
    mount();
    await screen.findByText('Ayu');
    fireEvent.click(screen.getByRole('button', { name: 'Impor saldo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Impor saldo' });
    fireEvent.change(within(dialog as HTMLElement).getByLabelText(/data json/i), { target: { value: '{bukan json' } });
    fireEvent.click(within(dialog as HTMLElement).getByRole('button', { name: 'Pratinjau' }));
    expect(await within(dialog as HTMLElement).findByRole('alert')).toBeTruthy();
    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls.filter((c) => String(c[0]).includes('/hris/balances/import'))).toHaveLength(0);
  });
});
