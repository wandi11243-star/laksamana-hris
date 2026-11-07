import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HrisSettings } from '@laksamana/api';
import { Pengaturan } from './Pengaturan';
import { PenyediaAuth } from '../../lib/auth';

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

const PENGATURAN_PAYROLL_MOCK = {
  versi: 3,
  tarifLemburJam: 10000,
  maksLemburJamHari: 4,
  pembagiJam: 173,
  overtimeLeaveJam: 10,
  overtimeLeaveBerlakuBulan: 3,
  hariKerjaSebulan: 26,
  pembulatan: 'ratusan',
  thrHMinus: 7,
  bankUtama: 'BCA',
  daftarBank: ['BCA'],
  plafonKlaim: { bbm: 0, parkir: 200000, atk: 0, medis: 0, dinas: 0 },
  dendaProbation: { aktif: true, telatPerKejadian: 0, alpaPerHari: 0 },
  pajakAktif: false,
  bpjsAktif: false,
  jabatanEligible: [],
  terPerTahun: [],
  bpjsPerTahun: [],
  komponenGaji: [],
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

function pasangMock(
  putSettings: PutMode = { jenis: 'sukses' },
  settings: HrisSettings = settingsAwal,
  opsi: { bolehAturKomponen?: boolean } = {},
) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', bolehAturKomponen: opsi.bolehAturKomponen ?? true, perhatian: [] });
    if (u.endsWith('/hris/faces')) return json([{ user_id: 'u9', nama: 'Siti' }]);
    if (u.includes('/hris/roster/aturan')) {
      if (method === 'PUT') return json({ maksBeruntun: 5, jedaMin: 10 });
      return json({ maksBeruntun: 6, jedaMin: 10 });
    }
    if (u.includes('/hris/payroll/pengaturan')) {
      if (method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return json({ ...PENGATURAN_PAYROLL_MOCK, ...body, versi: 4 });
      }
      return json(PENGATURAN_PAYROLL_MOCK);
    }
    if (u.includes('/hris/kelola/jabatan')) return json({ jabatan: [] });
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

function tampil(rute = '/kelola/pengaturan') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[rute]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/kelola/pengaturan/:topik?" element={<Pengaturan />} />
            <Route path="/kelola/pengaturan" element={<Pengaturan />} />
          </Routes>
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

async function bukaLanjutan() {
  const summary = await screen.findByText('Pengaturan teknis');
  const details = summary.closest('details') as HTMLDetailsElement;
  if (!details.open) fireEvent.click(summary);
  return details;
}

async function bukaKategori(namaKartu: string) {
  if (namaKartu === 'Wajah') {
    const lanjutan = await bukaLanjutan();
    fireEvent.click(within(lanjutan).getByRole('button', { name: 'Ubah' }));
    return;
  }
  if (namaKartu === 'Durasi kerja cadangan') {
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah durasi' }));
    return;
  }
  const pertanyaan: Record<string, string> = {
    'Jendela absen masuk': 'Kapan kru boleh absen masuk?',
    'Lokasi dan GPS': 'Seberapa ketat GPS?',
    Roster: 'Kapan roster diberi peringatan?',
  };
  const judul = await screen.findByRole('heading', { name: pertanyaan[namaKartu] ?? namaKartu });
  fireEvent.click(within(judul.closest('section') as HTMLElement).getByRole('button', { name: 'Ubah' }));
}

const settings = {
  awalMenit: 120,
  toleransiTelat: 8,
  tanpaShiftBoleh: false,
  pulangLewatMenit: 90,
  koreksiMaksHari: 11,
  akurasiMaks: 80,
  perhatianTelatMenit: 20,
  perhatianPulangMenit: 45,
  durasiKerja: { default: 540, orang: {} },
  wajahAmbang: { default: { metric: 'cosine', ambang: 0.637 } },
};
function setup() {
  pasangMock({ jenis: 'sukses' }, settings);
  return tampil();
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Pengaturan absensi', () => {
  it('membentuk garis waktu dari nilai pengaturan tersimpan', async () => {
    setup();
    expect(await screen.findByText('12:00')).toBeTruthy();
    expect(screen.getByText('14:08')).toBeTruthy();
    expect(screen.getAllByText('23:00').length).toBeGreaterThan(0);
    expect(screen.getByText('00:30 besok')).toBeTruthy();
    expect(screen.getByText('11 hari ke belakang. Periode yang sudah dikunci tidak bisa dikoreksi.')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Kapan roster diberi peringatan?' })).toBeTruthy();
  });

  it('menyimpan koreksiMaksHari dari editor 1 sampai 31', async () => {
    setup();
    const section = (await screen.findByRole('heading', { name: 'Berapa hari kru boleh mengajukan koreksi absen?' })).closest('section') as HTMLElement;
    fireEvent.click(within(section).getByRole('button', { name: 'Ubah' }));
    fireEvent.change(await screen.findByLabelText('Batas pengajuan koreksi (hari)'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan batas koreksi' }));
    await waitFor(() => {
      const call = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find((c) => c[1]?.method === 'PUT');
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call?.[1]?.body)).data).toEqual({ koreksiMaksHari: 5 });
    });
  });

  it('memisahkan batas pulang dan durasi kerja lanjutan saat menyimpan', async () => {
    setup();
    const pulang = (await screen.findByRole('heading', { name: 'Kapan dihitung pulang cepat?' })).closest('section') as HTMLElement;
    fireEvent.click(within(pulang).getByRole('button', { name: 'Ubah' }));
    expect(await screen.findByRole('heading', { name: 'Ubah batas pulang lewat' })).toBeTruthy();
    expect(await screen.findByRole('spinbutton', { name: /Batas pulang lewat/ })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /Durasi default/ })).toBeNull();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Batas pulang lewat/ }), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(JSON.parse(String((global.fetch as ReturnType<typeof vi.fn>).mock.calls.find((c) => c[1]?.method === 'PUT')?.[1]?.body)).data).toEqual({ pulangLewatMenit: 120 }));

    fireEvent.click(await screen.findByRole('button', { name: 'Ubah durasi' }));
    fireEvent.change(await screen.findByRole('textbox', { name: /Durasi default/ }), { target: { value: '8:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan durasi' }));
    await waitFor(() => {
      const saves = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => c[1]?.method === 'PUT');
      expect(JSON.parse(String(saves[1]?.[1]?.body)).data).toEqual({ durasiKerja: { default: 510, orang: {} } });
    });
  });
});


describe('Regresi Pengaturan per kategori', () => {
  it('menampilkan metric threshold override model yang sedang aktif', async () => {
    pasangMock({ jenis: 'sukses' }, {
      ...settingsAwal,
      wajahAmbang: {
        default: { metric: 'cosine', ambang: 0.7 },
        'sface-2021dec-int8': { metric: 'euclidean', ambang: 0.637 },
      },
    });
    tampil();
    expect((await screen.findByText('Pengaturan teknis')).closest('details')).not.toHaveAttribute('open');
    const lanjutan = await bukaLanjutan();
    expect(within(lanjutan).getByText('sface-2021dec-int8')).toBeVisible();
    expect(within(lanjutan).getByText('euclidean')).toBeVisible();
    expect(within(lanjutan).getByText('0.637 dari 1')).toBeVisible();
  });

  it('simpan masuk hanya mengirim key kategori itu', async () => {
    pasangMock();
    tampil();
    await bukaKategori('Jendela absen masuk');
    fireEvent.change(await screen.findByLabelText(/Boleh absen mulai/), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(Object.keys(badan.data).sort()).toEqual(['awalMenit', 'tanpaShiftBoleh', 'toleransiTelat']);
    expect(badan.data.awalMenit).toBe(120);
    expect(await screen.findByText('Pengaturan tersimpan.')).toBeTruthy();
  });

  it('simpan durasi mengirim objek durasiKerja utuh dengan orang lama', async () => {
    pasangMock();
    tampil();
    await bukaKategori('Durasi kerja cadangan');
    // Existing per-person entry from the server stays visible (lookup kept).
    expect((await screen.findAllByText('Siti · 10:00')).length).toBeGreaterThan(0);
    fireEvent.change(await screen.findByRole('textbox', { name: /Durasi default/ }), { target: { value: '8:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan durasi' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(Object.keys(badan.data)).toEqual(['durasiKerja']);
    expect(badan.data.durasiKerja).toEqual({ default: 510, orang: { u9: 600 } });
  });

  it.each(['cosine', 'euclidean'] as const)('simpan wajah mempertahankan metric %s dan model lain', async (metric) => {
    const wajahAmbang = {
      ...settingsAwal.wajahAmbang,
      default: { metric, ambang: metric === 'cosine' ? 0.637 : 1.2 },
      'model-lama': { metric: 'euclidean', ambang: 1.5 },
    };
    pasangMock({ jenis: 'sukses' }, { ...settingsAwal, wajahAmbang });
    tampil();
    await bukaKategori('Wajah');
    fireEvent.change(await screen.findByLabelText(/Skor kemiripan minimal/), { target: { value: '0.7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(Object.keys(badan.data)).toEqual(['wajahAmbang']);
    expect(badan.data.wajahAmbang).toEqual({ ...wajahAmbang, default: { metric, ambang: 0.7 } });
  });

  it('refetch tidak mengubah snapshot durasi saat editor terbuka', async () => {
    pasangMock();
    const qc = tampil();
    await bukaKategori('Durasi kerja cadangan');
    fireEvent.change(await screen.findByRole('textbox', { name: /Durasi default/ }), { target: { value: '8:45' } });
    await act(async () => {
      qc.setQueryData(['pengaturan'], { ...settingsAwal, durasiKerja: { default: 480, orang: { u8: 420 } } });
    });
    expect(screen.getAllByText('Siti · 10:00').length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: /Durasi default/ })).toHaveValue('8:45');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan durasi' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(badan.data.durasiKerja).toEqual({ default: 525, orang: { u9: 600 } });
  });

  it('refetch metric wajah tidak mengubah makna draft yang sedang diedit', async () => {
    pasangMock();
    const qc = tampil();
    await bukaKategori('Wajah');
    fireEvent.change(await screen.findByLabelText(/Skor kemiripan minimal/), { target: { value: '0.7' } });
    await act(async () => {
      qc.setQueryData(['pengaturan'], { ...settingsAwal, wajahAmbang: { default: { metric: 'euclidean', ambang: 1.2 } } });
    });
    expect(screen.getByLabelText(/Skor kemiripan minimal \(cosine\)/)).toBeTruthy();
    expect(screen.getByLabelText(/Skor kemiripan minimal \(cosine\)/)).toHaveValue(0.7);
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
    await bukaKategori('Roster');
    fireEvent.change(await screen.findByLabelText('Maksimal hari masuk beruntun'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan aturan' }));
    await waitFor(() => expect(panggilPut('/hris/roster/aturan')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/roster/aturan')[0]?.[1]?.body ?? '{}'));
    expect(badan).toEqual({ maksBeruntun: 5, jedaMin: 10 });
    expect(panggilPut('/hris/settings')).toHaveLength(0);
  });

  it('menyimpan tanggal mulai roster bulan depan di pengaturan HR', async () => {
    pasangMock();
    tampil();
    const pertanyaan = await screen.findByRole('heading', { name: 'Mulai tanggal berapa kepala Divisi mengisi roster bulan depan?' });
    const section = pertanyaan.closest('section') as HTMLElement;
    fireEvent.change(within(section).getByLabelText('Tanggal mulai roster'), { target: { value: '22' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(panggilPut('/hris/settings')).toHaveLength(1));
    const badan = JSON.parse(String(panggilPut('/hris/settings')[0]?.[1]?.body ?? '{}'));
    expect(badan).toEqual({ data: { rosterHariMulai: 22 } });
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
    await bukaKategori('Lokasi dan GPS');
    expect(await screen.findByLabelText(/Batas akurasi GPS/)).toHaveValue(100);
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
    expect(screen.queryByText('Pengaturan tersimpan.')).toBeNull();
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
    expect(screen.getByLabelText(/Batas akurasi GPS/)).toHaveValue(80);
    expect(panggilPut('/hris/settings')).toHaveLength(1);
  });

  it('kartu pengaturan lembur hanya mengirim kuncinya sendiri tanpa komponenGaji', async () => {
    pasangMock();
    tampil('/kelola/pengaturan/lembur-klaim');
    const judul = await screen.findByRole('heading', { name: 'Bagaimana aturan tarif dan batas jam lembur?' });
    const section = judul.closest('section') as HTMLElement;
    fireEvent.click(within(section).getByRole('button', { name: 'Ubah' }));

    const modal = await screen.findByRole('dialog', { name: 'Ubah Aturan Lembur' });
    fireEvent.click(within(modal).getByRole('button', { name: /simpan aturan lembur/i }));

    await waitFor(() => {
      const putCalls = panggilPut('/hris/payroll/pengaturan');
      expect(putCalls.length).toBeGreaterThan(0);
      const badan = JSON.parse(String(putCalls[0]?.[1]?.body ?? '{}'));
      expect(badan).not.toHaveProperty('komponenGaji');
      expect(Object.keys(badan).sort()).toEqual(
        ['maksLemburJamHari', 'overtimeLeaveBerlakuBulan', 'overtimeLeaveJam', 'tarifLemburJam'].sort(),
      );
    });
  });

  it('kartu pencairan cuti bersifat read-only saat bolehAturKomponen false', async () => {
    pasangMock({ jenis: 'sukses' }, settingsAwal, { bolehAturKomponen: false });
    tampil('/kelola/pengaturan/cuti');
    const judul = await screen.findByRole('heading', { name: 'Apakah sisa cuti bisa dicairkan menjadi uang?' });
    const section = judul.closest('section') as HTMLElement;
    const tombolUbah = within(section).getByRole('button', { name: 'Ubah' });
    expect(tombolUbah).toBeDisabled();
    expect(within(section).getByText('Hanya Admin Modul HRIS')).toBeTruthy();
  });
});

