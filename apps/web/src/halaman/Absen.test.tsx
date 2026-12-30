import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { Absen } from './Absen';
import { PenyediaAuth } from '../lib/auth';

// Records every `aktif` value Kamera ever receives: submitting must never
// stop the stream (capture runs after submit, on step 2).
const { aktifTerekam } = vi.hoisted(() => ({ aktifTerekam: [] as boolean[] }));
const { gpsCalls } = vi.hoisted(() => ({ gpsCalls: [] as string[] }));
const { fotoTerekam } = vi.hoisted(() => ({ fotoTerekam: [] as boolean[] }));
const { sidikAntre } = vi.hoisted(() => ({ sidikAntre: [] as Array<Record<string, unknown> | Error> }));

vi.mock('../lib/wajah/Kamera', () => ({
  Kamera: (p: { videoRef?: { current: HTMLVideoElement | null }; aktif?: boolean; onSiap?: (siap: boolean) => void }) => {
    if (p.videoRef) p.videoRef.current = document.createElement('video');
    aktifTerekam.push(p.aktif ?? true);
    useEffect(() => {
      p.onSiap?.(true);
    });
    return <div data-testid="kamera" />;
  },
  jepret: async () => {
    fotoTerekam.push(true);
    return {
      blob: new Blob(['foto'], { type: 'image/jpeg' }),
      piksel: { width: 4, height: 4, rgb: new Float32Array(48).fill(128) },
    };
  },
}));

vi.mock('../komponen/Peta', () => ({
  Peta: () => <div data-testid="peta" />,
}));

vi.mock('../lib/sidik', () => ({
  GalatSidik: class GalatSidik extends Error {
    jenis: string;
    kode: string;
    constructor(jenis: string, kode: string, pesan: string) {
      super(pesan);
      this.name = 'GalatSidik';
      this.jenis = jenis;
      this.kode = kode;
    }
  },
  mintaSidik: async () => {
    const berikut = sidikAntre.shift();
    if (berikut instanceof Error) throw berikut;
    return (
      (berikut as { descriptor: number[]; arah: string; buktiWajah: string } | undefined) ?? {
        descriptor: new Array(128).fill(0.1),
        arah: 'lurus',
        buktiWajah: 'bukti-x',
      }
    );
  },
}));

const punchValid = {
  duplikat: false,
  punch: {
    id: 'k1', arah: 'MASUK', jam: '08:05', status: 'VALID', alasan_antrean: [],
    telat_menit: 0, pulang_awal: false, kurang_menit: 0, curiga: [],
  },
  wajahTerdaftar: true,
};

// All-day shift so wall-clock time never triggers a shift guess.
const todayDasar = {
  siapa: { id: 'u1', nama: 'Kru' },
  tgl: 'Sab, 17 Okt 2026',
  waktuServer: 0,
  jam: '09:47',
  shift: { kode: 'OFFICE', mulai: '00:00', selesai: '23:59', lintas_hari: false, sumber: 'jadwal', libur: 0 },
  masuk: null,
  pulang: null,
  wajahTerdaftar: true,
  lokasi: [],
  aturan: { akurasiMaks: 100, awalMenit: 180, pulangLewatMenit: 180, toleransiTelat: 5 },
  targetMenit: null,
  bolehPulang: null,
  perhatian: [],
  lingkup: 'sendiri',
};

interface MockOpsi {
  gps?: { akurasi?: number; gagal?: boolean };
  today?: Record<string, unknown>;
  cek?: Record<string, unknown> | { status: number; code: string };
  punches?: Array<Record<string, unknown> | { status: number; code: string; message?: string; details?: unknown }>;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, status: number, message = code, details?: unknown): Response {
  return new Response(JSON.stringify({ error: { code, message, details } }), { status });
}

function pasangMock(opsi: MockOpsi = {}) {
  gpsCalls.length = 0;
  fotoTerekam.length = 0;
  const today = { ...todayDasar, ...(opsi.today ?? {}) };
  const cek = opsi.cek ?? { terdaftar: true, cocok: true };
  const antrePunches = [...(opsi.punches ?? [punchValid])];
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (ok: (p: unknown) => void) => {
        gpsCalls.push('sekali');
        ok({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 10 } });
      },
      watchPosition: (ok: (p: unknown) => void, gagal: (e: unknown) => void) => {
        gpsCalls.push('pantau');
        if (opsi.gps?.gagal) gagal({ code: 1, PERMISSION_DENIED: 1 });
        else ok({ coords: { latitude: -6.2, longitude: 106.8, accuracy: opsi.gps?.akurasi ?? 10 } });
        return 1;
      },
      clearWatch: () => {},
    },
  });
  global.fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    if (String(url).endsWith('/hris/me/today')) return json(today);
    if (String(url).endsWith('/hris/faces/me/cek')) {
      if ('status' in (cek as object)) {
        const c = cek as { status: number; code: string };
        return galat(c.code, c.status);
      }
      return json(cek);
    }
    if (String(url).endsWith('/hris/punches')) {
      const berikut = antrePunches.shift() ?? punchValid;
      if ('status' in (berikut as object)) {
        const b = berikut as { status: number; code: string; message?: string; details?: unknown };
        return galat(b.code, b.status, b.message, b.details);
      }
      return json(berikut, 201);
    }
    return galat('unknown', 500);
  }) as never;
}

function tampil(entri: string[] = ['/absen']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={entri}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Absen />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function keLangkahWajah() {
  await waitFor(() => {
    if (screen.queryByTestId('kamera')) return;
    expect(screen.getByRole('button', { name: /lanjutkan/i })).toBeEnabled();
  });
  if (!screen.queryByTestId('kamera')) fireEvent.click(screen.getByRole('button', { name: /lanjutkan/i }));
  expect(await screen.findByTestId('kamera')).toBeTruthy();
}

async function simpanCatatan(teks: string) {
  fireEvent.change(screen.getByRole('textbox', { name: /alasan/i }), { target: { value: teks } });
  fireEvent.click(screen.getByRole('button', { name: /simpan keterangan/i }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /keterangan absen/i })).toBeNull());
}

async function isiCatatan(teks: string) {
  fireEvent.click(screen.getByRole('button', { name: /tambah keterangan|^isi keterangan$|ubah keterangan/i }));
  await screen.findByRole('dialog', { name: /keterangan absen/i });
  await simpanCatatan(teks);
}

function panggilPunches() {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).endsWith('/hris/punches'));
}

describe('Absen', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sidikAntre.length = 0;
  });

  // The crew phone clock decides the hint, so these pin only Date.
  const jamHp = (h: number, m: number) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 9, 17, h, m) });
  };
  const office = { kode: 'OFFICE', mulai: '10:00', selesai: '19:00', lintas_hari: false, sumber: 'JADWAL', libur: 0, toleransi: 9, fleksibel_menit: 540 };

  it('shift fleksibel lewat jam masuk wajib catatan sebelum foto', async () => {
    jamHp(12, 0);
    pasangMock({ today: { shift: office } });
    tampil();
    await keLangkahWajah();
    expect(screen.getByText(/kerja dihitung 9 jam dari absen masuk/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /foto & kirim absen/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^isi keterangan$/i }));
    await screen.findByRole('dialog', { name: /keterangan absen/i });
    expect(panggilPunches()).toHaveLength(0);
    expect(document.querySelector('.absen-penuh')).toBeNull();
    const kamera = screen.getByTestId('kamera');
    await simpanCatatan('ketemu vendor');
    // Saved note: full-screen photo on the same camera node, nothing sent yet.
    expect(document.querySelector('.absen-penuh')).toBeTruthy();
    expect(screen.getByTestId('kamera')).toBe(kamera);
    expect(screen.queryByRole('button', { name: /^isi keterangan$/i })).toBeNull();
    expect(screen.getByRole('button', { name: /ubah keterangan/i })).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    await waitFor(() => expect(panggilPunches()).toHaveLength(1));
    expect(JSON.parse(String((panggilPunches()[0]?.[1] as RequestInit).body)).alasan).toBe('ketemu vendor');
  });

  it('shift fleksibel: dalam toleransi tanpa catatan, datang awal diberi tahu hitungannya', async () => {
    jamHp(10, 9);
    pasangMock({ today: { shift: office } });
    tampil();
    await keLangkahWajah();
    expect(screen.getByText('Tambah keterangan (opsional)')).toBeTruthy();
    expect(screen.queryByText(/dari absen masuk/)).toBeNull();
    cleanup();

    jamHp(9, 30);
    pasangMock({ today: { shift: office } });
    tampil();
    await keLangkahWajah();
    expect(screen.getByText('Tambah keterangan (opsional)')).toBeTruthy();
    expect(screen.getByText(/Datang lebih awal: kerja dihitung 9 jam dari absen masuk/)).toBeTruthy();
  });

  it('langkah 1 lokasi lalu langkah 2 kirim MASUK tercatat', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByText((_, el) => el?.textContent === 'Langkah 1 dari 2')).toBeTruthy();
    expect(await screen.findByTestId('peta')).toBeTruthy();
    expect(await screen.findByText(/lokasi ditemukan/i)).toBeTruthy();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = panggilPunches();
    expect(panggil).toHaveLength(1);
    const badan = JSON.parse(String(panggil[0]?.[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ arah: 'MASUK', lat: -6.2, lng: 106.8, akurasi: 10, model: 'auraface-v1' });
    expect(badan.descriptor).toHaveLength(128);
    expect(badan.buktiWajah).toBe('bukti-x');
    expect(typeof badan.foto).toBe('string');
  });

  it('rute kru tidak mengarah ke /siapkan', async () => {
    pasangMock();
    tampil();
    await keLangkahWajah();
    expect(screen.queryByRole('link', { name: /buka siapkan aplikasi/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
  });

  it('layanan mati: absen tidak terkirim tanpa wajah', async () => {
    pasangMock();
    const { GalatSidik } = await import('../lib/sidik');
    sidikAntre.push(new GalatSidik('layanan_mati', 'layanan_mati', 'Pengenal wajah tidak bisa dihubungi.'));
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Pengenal wajah tidak bisa dihubungi.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /isi keterangan|kirim ulang/i })).toBeNull();
    expect(panggilPunches()).toHaveLength(0);
    // The next try with a readable face goes through.
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const badan = JSON.parse(String(panggilPunches()[0]?.[1]?.body ?? '{}'));
    expect(badan.descriptor).toHaveLength(128);
  });

  it('wajah palsu: selalu foto ulang, tidak pernah dikirim', async () => {
    pasangMock();
    const { GalatSidik } = await import('../lib/sidik');
    sidikAntre.push(new GalatSidik('wajah', 'wajah_palsu', 'palsu'));
    sidikAntre.push(new GalatSidik('wajah', 'wajah_palsu', 'palsu'));
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText(/belum terbaca asli\. Hadap kamera langsung/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    await waitFor(() => expect(sidikAntre).toHaveLength(0));
    expect(screen.queryByRole('button', { name: /isi keterangan|kirim ulang/i })).toBeNull();
    expect(panggilPunches()).toHaveLength(0);
  });

  it('fix dipakai ulang tanpa ambil GPS kedua', async () => {
    pasangMock();
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    // One watch for step 1; sending reuses the fix, never re-reads GPS.
    expect(gpsCalls).toEqual(['pantau']);
  });

  it('fix basi kembali ke langkah 1 dan ambil ulang', async () => {
    pasangMock();
    const nyata = Date.now();
    const tiruan = vi.spyOn(Date, 'now').mockReturnValue(nyata);
    tampil();
    await keLangkahWajah();
    tiruan.mockReturnValue(nyata + 61_000);
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText(/kedaluwarsa/i)).toBeTruthy();
    expect(await screen.findByText((_, el) => el?.textContent === 'Langkah 1 dari 2')).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    // Returning to step 1 triggers a fresh acquisition.
    await waitFor(() => expect(gpsCalls.length).toBeGreaterThan(1));
  });

  it('cek wajah gagal 2x lalu bisa ajukan ke atasan lewat sheet', async () => {
    pasangMock({ cek: { terdaftar: true, cocok: false } });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText(/wajah tidak cocok/i)).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ajukan ke atasan/i }));
    expect(await screen.findByRole('dialog', { name: /keterangan absen/i })).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    await simpanCatatan('lampu redup');
    fireEvent.click(screen.getByRole('button', { name: /ajukan ke atasan/i }));
    expect(await screen.findByRole('dialog', { name: /ajukan ke atasan/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = panggilPunches();
    expect(panggil).toHaveLength(1);
    expect(JSON.parse(String(panggil[0]?.[1]?.body ?? '{}'))).toMatchObject({ alasan: 'lampu redup' });
  });

  it('cek wajah 404 dilewati untuk API lama', async () => {
    pasangMock({ cek: { status: 404, code: 'not_found' } });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    expect(panggilPunches()).toHaveLength(1);
  });

  it('422 minta catatan lalu kirim ulang payload yang sama', async () => {
    pasangMock({ punches: [{ status: 422, code: 'validation_failed' }, punchValid] });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText(/butuh keterangan/i)).toBeTruthy();
    await isiCatatan('dinas luar kota');
    fireEvent.click(screen.getByRole('button', { name: /kirim ulang/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = panggilPunches();
    expect(panggil).toHaveLength(2);
    const pertama = JSON.parse(String(panggil[0]?.[1]?.body ?? '{}'));
    const kedua = JSON.parse(String(panggil[1]?.[1]?.body ?? '{}'));
    expect(pertama.alasan).toBeUndefined();
    expect(kedua.alasan).toBe('dinas luar kota');
    for (const k of ['lat', 'lng', 'akurasi', 'model', 'foto'] as const) {
      expect(kedua[k]).toEqual(pertama[k]);
    }
    expect(kedua.descriptor).toEqual(pertama.descriptor);
  });

  it('pulang awal memakai dialog dengan target sebenarnya', async () => {
    pasangMock({
      today: {
        masuk: { id: 'm1', arah: 'MASUK', jam: '08:05', waktu: Date.now() - 3_600_000, status: 'VALID', alasan_antrean: [] },
        targetMenit: 540,
        bolehPulang: '17:00',
      },
    });
    tampil(['/absen?arah=pulang']);
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByRole('dialog', { name: /pulang lebih awal/i })).toBeTruthy();
    expect(await screen.findByText(/boleh pulang 17:00/i)).toBeTruthy();
    expect(await screen.findByText(/masih kurang/i)).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /tetap absen pulang/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    expect(panggilPunches()).toHaveLength(1);
  });

  it('di luar area wajib catatan sebelum kirim', async () => {
    pasangMock({
      today: {
        lokasi: [{ id: 'l1', nama: 'Outlet', lat: 10, lng: 10, radius: 120, aktif: true }],
      },
    });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^isi keterangan$/i }));
    fireEvent.click(screen.getByRole('button', { name: /simpan keterangan/i }));
    expect(await screen.findByText(/isi keterangan dulu sebelum melanjutkan/i)).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    await simpanCatatan('dinas luar');
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
  });

  it('di dalam area langsung ke kamera tanpa tombol lanjut', async () => {
    pasangMock({
      today: {
        lokasi: [{ id: 'l1', nama: 'Outlet', lat: -6.2, lng: 106.8, radius: 120, aktif: true }],
      },
    });
    tampil();
    expect(await screen.findByTestId('kamera')).toBeTruthy();
    expect(screen.getByText(/lokasi sesuai/i)).toBeTruthy();
    expect(screen.queryByTestId('peta')).toBeNull();
    expect(screen.getByTestId('kamera')).toBeTruthy();
  });

  it.each([
    { nama: 'tanpa jadwal', today: { shift: null }, entri: '/absen' },
    { nama: 'pulang tanpa masuk', today: {}, entri: '/absen?arah=pulang' },
  ])('lokasi valid langsung ke kamera saat $nama, catatan tetap wajib sebelum foto', async ({ today, entri }) => {
    pasangMock({ today: { ...today, lokasi: [{ id: 'l1', nama: 'Outlet', lat: -6.2, lng: 106.8, radius: 120, aktif: true }] } });
    tampil([entri]);
    expect(await screen.findByTestId('kamera')).toBeTruthy();
    expect(screen.getAllByTestId('kamera')).toHaveLength(1);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(panggilPunches()).toHaveLength(0);
    expect(fotoTerekam).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /^isi keterangan$/i }));
    expect(await screen.findByRole('dialog', { name: /keterangan absen/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /simpan keterangan/i }));
    expect(await screen.findByText(/isi keterangan dulu sebelum melanjutkan/i)).toBeTruthy();
    expect(fotoTerekam).toHaveLength(0);
    await simpanCatatan('Absen sebelumnya terlewat.');
    expect(screen.getByTestId('kamera')).toBeTruthy();
    expect(fotoTerekam).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    expect(fotoTerekam).toHaveLength(1);
    expect(JSON.parse(String(panggilPunches()[0]?.[1]?.body))).toMatchObject({ alasan: 'Absen sebelumnya terlewat.' });
  });

  it('kembali manual tidak dipantulkan ke kamera; catatan tersimpan', async () => {
    pasangMock({ today: { lokasi: [{ id: 'l1', nama: 'Outlet', lat: -6.2, lng: 106.8, radius: 120, aktif: true }] } });
    tampil();
    await screen.findByTestId('kamera');
    await isiCatatan('Catatan tersimpan');
    fireEvent.click(screen.getByRole('button', { name: /kembali ke langkah lokasi/i }));
    expect(await screen.findByTestId('peta')).toBeTruthy();
    expect(screen.queryByTestId('kamera')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /lanjutkan/i }));
    expect(await screen.findByTestId('kamera')).toBeTruthy();
    expect(screen.getAllByTestId('kamera')).toHaveLength(1);
    expect(screen.getByText('Catatan tersimpan')).toBeTruthy();
    expect(gpsCalls).toEqual(['pantau']);
  });

  it('menutup editor tidak menyimpan perubahan atau mengirim foto', async () => {
    pasangMock();
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /tambah keterangan/i }));
    fireEvent.change(await screen.findByRole('textbox', { name: /alasan/i }), { target: { value: 'Belum disimpan' } });
    fireEvent.click(screen.getByRole('button', { name: /tutup keterangan/i }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /keterangan absen/i })).toBeNull());
    expect(screen.queryByText('Belum disimpan')).toBeNull();
    expect(screen.getByTestId('kamera')).toBeTruthy();
    expect(fotoTerekam).toHaveLength(0);
    expect(panggilPunches()).toHaveLength(0);
  });

  it('lokasi nonaktif tidak dipakai untuk auto-lanjut', async () => {
    pasangMock({ today: { lokasi: [
      { id: 'mati', nama: 'Nonaktif', lat: -6.2, lng: 106.8, radius: 120, aktif: false },
      { id: 'aktif', nama: 'Aktif', lat: 10, lng: 10, radius: 120, aktif: true },
    ] } });
    tampil();
    await screen.findByText(/lokasi ditemukan/i);
    expect(screen.queryByTestId('kamera')).toBeNull();
    expect(screen.getByRole('button', { name: /lanjutkan/i })).toBeEnabled();
  });

  it.each(['akurasi buruk', 'offline'])('%s tetap di langkah lokasi untuk diperiksa kru', async (keadaan) => {
    pasangMock({ gps: { akurasi: keadaan === 'akurasi buruk' ? 250 : 10 }, today: {
      lokasi: [{ id: 'l1', nama: 'Outlet', lat: -6.2, lng: 106.8, radius: 120, aktif: true }],
    } });
    if (keadaan === 'offline') vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    if (keadaan === 'akurasi buruk') {
      const lokasi = await import('../lib/lokasi');
      vi.spyOn(lokasi, 'ambilPosisiTerbaik').mockResolvedValue({ lat: -6.2, lng: 106.8, akurasi: 250, diambilPada: Date.now() });
    }
    tampil();
    await screen.findByText(/lokasi ditemukan/i);
    expect(screen.queryByTestId('kamera')).toBeNull();
    expect(screen.getByRole('button', { name: /lanjutkan/i })).toBeEnabled();
    expect(fotoTerekam).toHaveLength(0);
    expect(panggilPunches()).toHaveLength(0);
  });

  it('izin GPS ditolak: ada retry dan jalan kembali, belum bisa membuka kamera', async () => {
    pasangMock({ gps: { gagal: true } });
    tampil();
    expect(await screen.findByText(/izin lokasi ditolak/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /coba lagi/i })).toBeEnabled();
    expect(screen.getByRole('link', { name: /kembali ke beranda/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /lanjutkan/i })).toBeDisabled();
    expect(screen.queryByTestId('kamera')).toBeNull();
  });

  it('lokasi 0,0 dilewati', async () => {
    pasangMock({
      today: {
        lokasi: [{ id: 'l0', nama: 'Nol', lat: 0, lng: 0, radius: 120, aktif: true }],
      },
    });
    tampil();
    expect(await screen.findByText(/belum ada lokasi absen terdaftar/i)).toBeTruthy();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
  });

  it('belum daftar wajah dikunci ke Daftar Wajah', async () => {
    pasangMock({ today: { wajahTerdaftar: false } });
    tampil();
    expect(await screen.findByText(/daftarkan wajah dulu/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /ke daftar wajah/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /foto & kirim absen/i })).toBeNull();
    expect(screen.getByRole('link', { name: /kembali ke beranda/i })).toBeTruthy();
    expect(gpsCalls).toHaveLength(0);
  });

  it('kamera tetap hidup selama pengiriman', async () => {
    aktifTerekam.length = 0;
    pasangMock();
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    expect(aktifTerekam.length).toBeGreaterThan(0);
    expect(aktifTerekam.every((a) => a === true)).toBe(true);
  });

  it('ganti arah ke PULANG di langkah 1', async () => {
    pasangMock();
    tampil();
    fireEvent.click(await screen.findByRole('radio', { name: 'Absen Pulang' }));
    expect(await screen.findByRole('heading', { name: /absen pulang/i })).toBeTruthy();
    await keLangkahWajah();
    expect(screen.getByRole('button', { name: /^isi keterangan$/i })).toBeTruthy();
  });

  it('hasil VALID: teks langsung di DOM dan bergetar pendek', async () => {
    const getarMock = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: getarMock });
    try {
      pasangMock();
      tampil();
      await keLangkahWajah();
      fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
      const kartu = await screen.findByTestId('hasil-absen');
      expect(kartu.textContent).toMatch(/Absen tercatat/);
      expect(kartu.textContent).toMatch(/08:05 WIB/);
      expect(kartu.className).not.toMatch(/hasil-tenang/);
      expect(getarMock).toHaveBeenCalledWith(15);
    } finally {
      Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: undefined });
    }
  });

  it('hasil antrean: tiba tenang tanpa skala dan bergetar dua ketukan', async () => {
    const getarMock = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: getarMock });
    try {
      pasangMock({
        punches: [
          {
            duplikat: false,
            punch: {
              id: 'k2', arah: 'MASUK', jam: '08:05', status: 'MENUNGGU', alasan_antrean: ['luar_area'],
              telat_menit: 0, pulang_awal: false, kurang_menit: 0, curiga: [],
            },
            wajahTerdaftar: true,
          },
        ],
      });
      tampil();
      await keLangkahWajah();
      await isiCatatan('dinas luar');
      fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
      const kartu = await screen.findByTestId('hasil-absen');
      expect(kartu.textContent).toMatch(/Menunggu keputusan HR/);
      expect(kartu.className).toMatch(/hasil-tenang/);
      expect(getarMock).toHaveBeenCalledWith([12, 60, 12]);
    } finally {
      Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: undefined });
    }
  });
  it('selesai absen masuk: drawer sukses dengan jam dan tombol Selesai', async () => {
    pasangMock();
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByRole('heading', { name: 'Absen Masuk berhasil' })).toBeTruthy();
    expect(screen.getByTestId('hasil-absen').textContent).toMatch(/08:05 WIB/);
    expect(screen.getByRole('button', { name: 'Selesai' })).toBeTruthy();
  });

  it('DW: Selesai dan tombol kembali menuju ringkasan Absen, bukan beranda', async () => {
    pasangMock({ today: { jenis: 'DW', dw_id: 'DW1' } });
    const Lokasi = () => <p data-testid="lokasi">{useLocation().pathname}{useLocation().search}</p>;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={['/absen?arah=masuk']}>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <Routes>
              <Route path="/absen" element={<><Absen /><Lokasi /></>} />
              <Route path="*" element={<Lokasi />} />
            </Routes>
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: 'Kembali ke absen' })).toHaveAttribute('href', '/absen');
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    await screen.findByRole('heading', { name: 'Absen Masuk berhasil' });
    fireEvent.click(screen.getByRole('button', { name: 'Selesai' }));
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).toBe('/absen'));
  });

  it('staf: tombol kembali tetap ke beranda', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByRole('link', { name: 'Kembali ke beranda' })).toHaveAttribute('href', '/');
  });

  it('kirim gagal di server: drawer gagal, kembali ke kamera', async () => {
    pasangMock({ punches: [{ status: 500, code: 'server_error' }] });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByRole('heading', { name: 'Absen Masuk gagal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kirim ulang' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Absen Masuk gagal' })).toBeNull());
    expect(screen.getByRole('button', { name: /foto & kirim absen/i })).toBeTruthy();
  });

  it('shift biasa tidak menampilkan blok', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByText('OFFICE · 00:00–23:59')).toBeTruthy();
    expect(screen.queryByText(/^Blok \d/)).toBeNull();
  });

  it('shift berblok: pulang blok 1 membuat layar menunggu blok 2', async () => {
    const kini = Date.now();
    pasangMock({
      today: {
        shift: {
          kode: 'SPLIT', mulai: '12:00', selesai: '23:59', lintas_hari: false, sumber: 'jadwal', libur: 0,
          blok: [{ mulai: '00:00', selesai: '12:00' }, { mulai: '12:00', selesai: '23:59' }],
        },
        blokAktif: 1,
        ketukanHariIni: [
          { id: 'm1', arah: 'MASUK', blok: 1, jam: '00:05', waktu: kini - 7 * 3_600_000, status: 'VALID', alasan_antrean: [] },
          { id: 'p1', arah: 'PULANG', blok: 1, jam: '12:01', waktu: kini - 3_600_000, status: 'VALID', alasan_antrean: [] },
        ],
        aturan: { akurasiMaks: 100, awalMenit: 720, pulangLewatMenit: 180, toleransiTelat: 5 },
      },
    });
    tampil();
    expect(await screen.findByText('SPLIT · Blok 2 · 12:00–23:59')).toBeTruthy();
    expect(await screen.findByText('Blok 1 selesai. Absen masuk untuk blok 2.')).toBeTruthy();
    expect(screen.queryByText('Semua blok shift hari ini sudah selesai.')).toBeNull();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = panggilPunches();
    expect(panggil).toHaveLength(1);
    expect(JSON.parse(String(panggil[0]?.[1]?.body ?? '{}'))).toMatchObject({ arah: 'MASUK' });
  });

  it('shift berblok: semua blok selesai ditandai, bukan disangka belum mulai', async () => {
    const kini = Date.now();
    pasangMock({
      today: {
        shift: {
          kode: 'SPLIT', mulai: '12:00', selesai: '23:59', lintas_hari: false, sumber: 'jadwal', libur: 0,
          blok: [{ mulai: '00:00', selesai: '12:00' }, { mulai: '12:00', selesai: '23:59' }],
        },
        blokAktif: 2,
        ketukanHariIni: [
          { id: 'm1', arah: 'MASUK', blok: 1, jam: '00:05', waktu: kini - 8 * 3_600_000, status: 'VALID', alasan_antrean: [] },
          { id: 'p1', arah: 'PULANG', blok: 1, jam: '12:01', waktu: kini - 4 * 3_600_000, status: 'VALID', alasan_antrean: [] },
          { id: 'm2', arah: 'MASUK', blok: 2, jam: '12:10', waktu: kini - 3 * 3_600_000, status: 'VALID', alasan_antrean: [] },
          { id: 'p2', arah: 'PULANG', blok: 2, jam: '23:01', waktu: kini - 3_600_000, status: 'VALID', alasan_antrean: [] },
        ],
      },
    });
    tampil();
    expect(await screen.findByText('Semua blok shift hari ini sudah selesai.')).toBeTruthy();
  });

  const sisaBuka = { tanggal_kerja: '2026-11-14', arah: 'PULANG', blok: 1, masuk_jam: '22:04', masuk_waktu: 1, perlu_koreksi: true };

  it('menahan MASUK saat ada sisa kemarin dan menawarkan koreksi', async () => {
    pasangMock({ today: { sisaKemarin: sisaBuka } });
    tampil(['/absen?arah=masuk']);
    const peringatan = await screen.findByRole('region', { name: 'Belum absen pulang' });
    expect(within(peringatan).getByText(/belum absen pulang untuk Sab, 14 Nov \(masuk 22:04\)/i)).toBeTruthy();
    expect(within(peringatan).getByRole('link', { name: /isi jam pulang/i }).getAttribute('href')).toBe('/pengajuan/koreksi?tanggal=2026-11-14&arah=PULANG&blok=1');
    expect(screen.getByRole('button', { name: /lanjutkan/i })).toBeDisabled();
    expect(panggilPunches()).toHaveLength(0);
  });

  it('menawarkan pindah ke Absen Pulang saat shift masih berjalan', async () => {
    pasangMock({ today: { sisaKemarin: { ...sisaBuka, perlu_koreksi: false } } });
    tampil(['/absen?arah=masuk']);
    const peringatan = await screen.findByRole('region', { name: 'Belum absen pulang' });
    fireEvent.click(within(peringatan).getByRole('button', { name: /pindah ke absen pulang/i }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Belum absen pulang' })).toBeNull());
    expect(screen.getByRole('button', { name: /lanjutkan/i })).toBeEnabled();
  });

  it('menampilkan pesan server untuk 409 belum_pulang', async () => {
    const pesan = 'Kamu belum absen pulang untuk Sab, 14 Nov 2026 (masuk 22:04). Absen pulang dulu sebelum absen masuk.';
    pasangMock({
      punches: [{
        status: 409, code: 'belum_pulang', message: pesan,
        details: { tanggal_kerja: '2026-11-14', blok: 1, masuk_jam: '22:04', masuk_waktu: 1, perlu_koreksi: true },
      }],
    });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /foto & kirim absen/i }));
    const peringatan = await screen.findByRole('region', { name: 'Belum absen pulang' });
    expect(within(peringatan).getByText(pesan)).toBeTruthy();
    expect(within(peringatan).getByRole('link', { name: /isi jam pulang/i }).getAttribute('href')).toBe('/pengajuan/koreksi?tanggal=2026-11-14&arah=PULANG&blok=1');
    expect(screen.getByRole('button', { name: /foto & kirim absen/i })).toBeDisabled();
  });

  it('mengarahkan PULANG tanpa masuk hari ini ke koreksi saat perlu koreksi', async () => {
    pasangMock({ today: { sisaKemarin: sisaBuka } });
    tampil(['/absen?arah=pulang']);
    expect(await screen.findByText(/harus lewat koreksi absen dengan jam pulang yang sebenarnya/i)).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /isi jam pulang/i })[0]?.getAttribute('href')).toBe('/pengajuan/koreksi?tanggal=2026-11-14&arah=PULANG&blok=1');
  });
});
