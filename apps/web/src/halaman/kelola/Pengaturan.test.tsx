import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Pengaturan } from './Pengaturan';
import { PenyediaAuth } from '../../lib/auth';

// Pengaturan per kategori (issue #349): six summaries, one editor at a
// time, partial saves only, nested objects kept whole, roster on its own
// endpoint, cancel writes nothing, failures keep the draft.

const settingsAwal = {
  awalMenit: 180,
  toleransiTelat: 5,
  tanpaShiftBoleh: false,
  pulangLewatMenit: 180,
  durasiKerja: { default: 540, orang: { u9: 600 } },
  akurasiMaks: 100,
  wajahAmbang: {
    default: { metric: 'cosine', ambang: 0.637 },
    'sface-2021dec-int8': { metric: 'cosine', ambang: 0.637 },
  },
  perhatianTelatMenit: 15,
  perhatianPulangMenit: 60,
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

type PutMode =
  | { jenis: 'sukses' }
  | { jenis: 'gagal'; code: string; message: string; status: number };

function pasangMock(putSettings: PutMode = { jenis: 'sukses' }, settings = settingsAwal) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.endsWith('/hris/faces')) return json([{ user_id: 'u9', nama: 'Siti' }]);
    if (u.includes('/hris/roster/aturan')) {
      if (method === 'PUT') return json({ maksBeruntun: 5, jedaMin: 10 });
      return json({ maksBeruntun: 6, jedaMin: 10 });
    }
    if (u.endsWith('/hris/settings')) {
      if (method === 'PUT') {
        if (putSettings.jenis === 'gagal') {
          return galat(putSettings.code, putSettings.message, putSettings.status);
        }
        return json(settings);
      }
      return json(settings);
    }
    return galat('unknown', 'unknown', 500);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Pengaturan />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return qc;
}

function panggilPut(akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1] as RequestInit | undefined)?.method === 'PUT' && String(c[0]).includes(akhir),
  );
}

async function bukaKategori(namaKartu: string) {
  const tab = namaKartu === 'Wajah' || namaKartu === 'Lokasi dan GPS'
    ? 'GPS & wajah'
    : namaKartu === 'Roster' ? 'Shift & roster' : 'Aturan absensi';
  fireEvent.click(await screen.findByRole('tab', { name: tab }));
  const kartu = await screen.findByText(namaKartu);
  const section = kartu.closest('section') as HTMLElement;
  const ubah = section.querySelector('button') as HTMLButtonElement;
  fireEvent.click(ubah);
}

describe('Pengaturan per kategori', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('mengelompokkan ringkasan dalam tiga tab dan memberi sumber aturan yang jelas', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByText('Jendela absen masuk')).toBeTruthy();
    expect(await screen.findByText('Pulang dan durasi kerja')).toBeTruthy();
    expect(await screen.findByRole('tab', { name: 'Shift & roster' })).toBeTruthy();
    expect(await screen.findByRole('tab', { name: 'Aturan absensi' })).toBeTruthy();
    expect(await screen.findByRole('tab', { name: 'GPS & wajah' })).toBeTruthy();
    expect(await screen.findByText('Asal target: Roster hari itu')).toBeTruthy();
    expect(await screen.findByText(/shift bawaan → cadangan/)).toBeTruthy();
    // Server values, not drafts.
    expect(await screen.findByText('180 menit = 3 jam')).toBeTruthy();
    expect(await screen.findByText('9:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'GPS & wajah' }));
    expect(await screen.findByText('Lokasi dan GPS')).toBeTruthy();
    expect(await screen.findByText('Wajah')).toBeTruthy();
    expect(await screen.findByText('100 meter')).toBeTruthy();
    expect(await screen.findByText('Model aktif absensi')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Shift & roster' }));
    expect(await screen.findByRole('link', { name: /Buka master Shift/ })).toBeTruthy();
    expect(await screen.findByRole('link', { name: /Buka Roster/ })).toBeTruthy();
    expect(await screen.findByRole('link', { name: /Buka Karyawan/ })).toBeTruthy();
  });

  it('tab berpindah dengan panah dan Home/End', async () => {
    pasangMock();
    tampil();
    const aturan = await screen.findByRole('tab', { name: 'Aturan absensi' });
    fireEvent.keyDown(aturan, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'GPS & wajah' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'GPS & wajah' }), { key: 'Home' });
    expect(screen.getByRole('tab', { name: 'Shift & roster' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Shift & roster' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'GPS & wajah' }).getAttribute('aria-selected')).toBe('true');
  });

  it('menampilkan metric threshold override model yang sedang aktif', async () => {
    pasangMock({ jenis: 'sukses' }, {
      ...settingsAwal,
      wajahAmbang: {
        default: { metric: 'cosine', ambang: 0.7 },
        'sface-2021dec-int8': { metric: 'euclidean', ambang: 0.637 },
      },
    });
    tampil();
    fireEvent.click(await screen.findByRole('tab', { name: 'GPS & wajah' }));
    expect(await screen.findByText('sface-2021dec-int8 · euclidean')).toBeTruthy();
    expect(screen.getByText('0.637')).toBeTruthy();
  });

  it('simulasi dua blok BAWAAN mengabaikan override orang dan tidak menghitung jeda', async () => {
    pasangMock();
    tampil();
    fireEvent.click(await screen.findByRole('tab', { name: 'Aturan absensi' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Bentuk jadwal' }), { target: { value: 'split' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Sumber jam' }), { target: { value: 'BAWAAN' } });
    fireEvent.click(screen.getByRole('switch', { name: /Ada override durasi per orang/ }));
    fireEvent.change(screen.getByLabelText('Absen masuk simulasi'), { target: { value: '11:20' } });
    fireEvent.change(screen.getByLabelText('Absen pulang simulasi'), { target: { value: '15:20' } });
    expect(await screen.findByText('Asal target: Shift bawaan')).toBeTruthy();
    expect(screen.getByText(/Total kerja contoh 9 jam tanpa jeda/)).toBeTruthy();
    expect(screen.getByText(/Blok 1: 4 jam kerja · dipilih dari absen masuk 11:20/)).toBeTruthy();
    expect(screen.getByText(/Target blok pulang 15.20 · durasi 4 jam/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Absen masuk simulasi'), { target: { value: '18:20' } });
    expect(screen.getByText(/Blok 2: 5 jam kerja · dipilih dari absen masuk 18:20/)).toBeTruthy();
    expect(screen.getByText(/Target blok pulang 23.20 · durasi 5 jam/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Absen masuk simulasi'), { target: { value: '07:50' } });
    expect(screen.getByText(/di luar jendela blok aktif/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Durasi orang contoh'), { target: { value: '' } });
    expect(screen.getByText(/Isi durasi orang dalam format jam:menit/)).toBeTruthy();
    expect(screen.queryByText(/Target blok pulang/)).toBeNull();
  });

  it('simpan masuk hanya mengirim key kategori itu', async () => {
    pasangMock();
    tampil();
    await bukaKategori('Jendela absen masuk');
    fireEvent.change(await screen.findByLabelText(/Buka awal absen masuk/), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(Object.keys(badan.data).sort()).toEqual(['awalMenit', 'tanpaShiftBoleh', 'toleransiTelat']);
    expect(badan.data.awalMenit).toBe(120);
    expect(await screen.findByText('Pengaturan tersimpan.')).toBeTruthy();
  });

  it('simpan pulang mengirim objek durasiKerja utuh dengan orang lama', async () => {
    pasangMock();
    tampil();
    await bukaKategori('Pulang dan durasi kerja');
    // Existing per-person entry from the server stays visible (lookup kept).
    expect((await screen.findAllByText('Siti · 10:00')).length).toBeGreaterThan(0);
    fireEvent.change(await screen.findByLabelText(/Batas pulang lewat/), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(Object.keys(badan.data).sort()).toEqual(['durasiKerja', 'pulangLewatMenit']);
    expect(badan.data.durasiKerja).toEqual({ default: 540, orang: { u9: 600 } });
  });

  it('simpan wajah mempertahankan metric dan model lain', async () => {
    pasangMock();
    tampil();
    await bukaKategori('Wajah');
    fireEvent.change(await screen.findByLabelText(/Ambang wajah/), { target: { value: '0.7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(Object.keys(badan.data)).toEqual(['wajahAmbang']);
    expect(badan.data.wajahAmbang.default).toEqual({ metric: 'cosine', ambang: 0.7 });
    expect(badan.data.wajahAmbang['sface-2021dec-int8']).toEqual({ metric: 'cosine', ambang: 0.637 });
  });

  it('refetch tidak mengubah snapshot durasi saat editor terbuka', async () => {
    pasangMock();
    const qc = tampil();
    await bukaKategori('Pulang dan durasi kerja');
    await act(async () => {
      qc.setQueryData(['pengaturan'], { ...settingsAwal, durasiKerja: { default: 480, orang: { u8: 420 } } });
    });
    expect(screen.getAllByText('Siti · 10:00').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(badan.data.durasiKerja).toEqual({ default: 540, orang: { u9: 600 } });
  });

  it('refetch metric wajah tidak mengubah makna draft yang sedang diedit', async () => {
    pasangMock();
    const qc = tampil();
    await bukaKategori('Wajah');
    fireEvent.change(await screen.findByLabelText(/Ambang wajah/), { target: { value: '0.7' } });
    await act(async () => {
      qc.setQueryData(['pengaturan'], { ...settingsAwal, wajahAmbang: { default: { metric: 'euclidean', ambang: 1.2 } } });
    });
    expect(screen.getByLabelText(/Ambang wajah \(cosine\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(badan.data.wajahAmbang).toEqual({
      ...settingsAwal.wajahAmbang,
      default: { metric: 'cosine', ambang: 0.7 },
    });
  });

  it('simpan roster memakai endpoint sendiri tanpa pembungkus data', async () => {
    pasangMock();
    tampil();
    fireEvent.click(await screen.findByRole('tab', { name: 'Shift & roster' }));
    const kartu = await screen.findByText('Roster');
    const section = kartu.closest('section') as HTMLElement;
    const ubah = Array.from(section.querySelectorAll('button')).find((b) => b.textContent === 'Ubah') as HTMLButtonElement;
    fireEvent.click(ubah);
    fireEvent.change(await screen.findByLabelText('Maksimal hari masuk beruntun'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan aturan' }));
    await waitFor(() => expect(panggilPut('/hris/roster/aturan')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/roster/aturan')[0]?.[1]?.body ?? '{}'));
    expect(badan).toEqual({ maksBeruntun: 5, jedaMin: 10 });
    expect(panggilPut('/hris/settings')).toHaveLength(0);
  });

  it('batal membuang draft tanpa menulis', async () => {
    pasangMock();
    tampil();
    await bukaKategori('Lokasi dan GPS');
    fireEvent.change(await screen.findByLabelText(/Batas akurasi GPS/), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    // Dirty guard asks first.
    fireEvent.click(await screen.findByRole('button', { name: 'Buang perubahan' }));
    await waitFor(() => expect(screen.queryByLabelText(/Batas akurasi GPS/)).toBeNull());
    expect(panggilPut('/hris/settings')).toHaveLength(0);
  });

  it('gagal simpan mempertahankan draft di editor', async () => {
    pasangMock({ jenis: 'gagal', code: 'validation_failed', message: 'Pengaturan akurasiMaks harus angka 10–1000.', status: 422 });
    tampil();
    await bukaKategori('Lokasi dan GPS');
    fireEvent.change(await screen.findByLabelText(/Batas akurasi GPS/), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    // Draft stays: the editor is still open with the typed value.
    expect((screen.getByLabelText(/Batas akurasi GPS/) as HTMLInputElement).value).toBe('50');
    expect(panggilPut('/hris/settings')).toHaveLength(1);
  });

  it('fallback server lama yang menolak semua key tidak memberi sukses palsu', async () => {
    pasangMock({ jenis: 'gagal', code: 'validation_failed', message: 'Pengaturan tidak dikenal: akurasiMaks.', status: 422 });
    tampil();
    await bukaKategori('Lokasi dan GPS');
    fireEvent.change(await screen.findByLabelText(/Batas akurasi GPS/), { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('alert').textContent).toMatch(/Tidak tersimpan di server lama/);
    expect(screen.queryByText('Pengaturan tersimpan.')).toBeNull();
    // Editor stays open with the draft.
    expect(screen.queryByLabelText(/Batas akurasi GPS/)).not.toBeNull();
  });
});
