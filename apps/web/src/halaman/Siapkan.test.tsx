import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Siapkan } from './Siapkan';
import { PenyediaAuth } from '../lib/auth';
import type { DataAplikasi } from '../lib/data';

const keadaan = vi.hoisted(() => ({
  data: {} as DataAplikasi,
  iphone: false,
  standalone: true,
  bisaPasang: false,
  wajahTerdaftar: true,
}));

vi.mock('../lib/data', async (impor) => ({
  ...((await impor()) as object),
  useDataAplikasi: () => keadaan.data,
}));

vi.mock('../lib/pasang', () => ({
  sedangStandalone: () => keadaan.standalone,
  usePasang: () => ({ standalone: keadaan.standalone, bisaPasang: keadaan.bisaPasang, pasang: async () => {} }),
}));

vi.mock('../lib/lokasi', async (impor) => ({
  ...((await impor()) as object),
  terkunciAbsen: () => keadaan.iphone,
}));

function dataDasar(isi: Partial<DataAplikasi>): DataAplikasi {
  return {
    status: 'memeriksa',
    manifes: null,
    rev: null,
    revAktif: null,
    pembaruan: false,
    totalByte: 24_390_949,
    selesaiByte: 0,
    urlAktif: '',
    selesaiBerkas: [],
    galat: '',
    jenisGalat: null,
    peringatanRuang: '',
    unduh: async () => {},
    periksaUlang: async () => {},
    ...isi,
  };
}

function todayFetch() {
  return vi.fn(async (url: string) => {
    if (String(url).endsWith('/hris/me/today')) {
      return new Response(
        JSON.stringify({
          data: {
            siapa: { id: 'u1', nama: 'Kru' },
            tgl: 'Sab, 17 Okt 2026',
            waktuServer: 0,
            jam: '09:47',
            shift: null,
            masuk: null,
            pulang: null,
            wajahTerdaftar: keadaan.wajahTerdaftar,
            lokasi: [],
            aturan: { akurasiMaks: 100, awalMenit: 180, pulangLewatMenit: 180, toleransiTelat: 5 },
            targetMenit: null,
            bolehPulang: null,
            perhatian: [],
            lingkup: 'sendiri',
          },
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'x' } }), { status: 500 });
  });
}

function Penanda() {
  const lokasi = useLocation();
  return <p data-testid="lokasi">di {lokasi.pathname}</p>;
}

function tampil() {
  global.fetch = todayFetch() as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/siapkan']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/siapkan" element={<Siapkan />} />
            <Route path="/daftar-wajah" element={<Penanda />} />
            <Route path="/" element={<Penanda />} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Siapkan', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    keadaan.iphone = false;
    keadaan.standalone = true;
    keadaan.bisaPasang = false;
    keadaan.wajahTerdaftar = true;
  });

  it('memeriksa menampilkan status tanpa tombol unduh', () => {
    keadaan.data = dataDasar({ status: 'memeriksa' });
    tampil();
    expect(screen.getByText(/memeriksa data/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /unduh sekarang/i })).toBeNull();
  });

  it('perlu-unduh menampilkan tombol, progres, dan tiga tahap', () => {
    keadaan.data = dataDasar({ status: 'perlu-unduh' });
    tampil();
    expect(screen.getByRole('button', { name: /unduh sekarang/i })).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: /kemajuan unduhan/i });
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
    expect(screen.getByText(/0,0 MB dari 24,4 MB/)).toBeTruthy();
    for (const t of ['Mesin pengenal', 'Model deteksi wajah', 'Model pengenal wajah']) {
      expect(screen.getByText(t)).toBeTruthy();
    }
  });

  it('iPhone yang belum dipasang mengunci unduhan', () => {
    keadaan.iphone = true;
    keadaan.standalone = false;
    keadaan.data = dataDasar({ status: 'perlu-unduh' });
    tampil();
    expect(screen.getByText(/pasang dulu ke layar utama/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /unduh sekarang/i }).hasAttribute('disabled')).toBe(true);
  });

  it('Android bisa melewati saran pasang', () => {
    keadaan.standalone = false;
    keadaan.bisaPasang = true;
    keadaan.data = dataDasar({ status: 'perlu-unduh' });
    tampil();
    expect(screen.getByRole('button', { name: /pasang aplikasi/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /lewati/i }));
    expect(screen.queryByRole('button', { name: /^pasang aplikasi$/i })).toBeNull();
    expect(screen.getByRole('button', { name: /unduh sekarang/i })).toBeTruthy();
  });

  it('siap tanpa wajah terdaftar menuju daftar wajah', async () => {
    keadaan.wajahTerdaftar = false;
    keadaan.data = dataDasar({ status: 'siap' });
    tampil();
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).toBe('di /daftar-wajah'));
  });

  it('siap dengan wajah terdaftar menuju beranda', async () => {
    keadaan.wajahTerdaftar = true;
    keadaan.data = dataDasar({ status: 'siap' });
    tampil();
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).toBe('di /'));
  });

  it('gagal menampilkan pesan dan tombol coba lagi', async () => {
    const periksaUlang = vi.fn(async () => {});
    keadaan.data = dataDasar({ status: 'gagal', galat: 'Tidak ada koneksi.', jenisGalat: 'offline', periksaUlang });
    tampil();
    expect(screen.getByText('Tidak ada koneksi.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /coba lagi/i }));
    expect(periksaUlang).toHaveBeenCalledTimes(1);
  });

  it('pembaruan menawarkan unduh atau lanjut', () => {
    keadaan.data = dataDasar({ status: 'siap', pembaruan: true, revAktif: 'lama' });
    tampil();
    expect(screen.getByText(/pembaruan data tersedia/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /unduh pembaruan/i })).toBeTruthy();
  });
});
