import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { Absen } from './Absen';
import { PenyediaAuth } from '../lib/auth';

// Records every `aktif` value Kamera ever receives: submitting must never
// stop the stream (capture runs after submit, on step 2).
const { aktifTerekam } = vi.hoisted(() => ({ aktifTerekam: [] as boolean[] }));
const { gpsCalls } = vi.hoisted(() => ({ gpsCalls: [] as string[] }));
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
  jepret: async () => ({
    blob: new Blob(['foto'], { type: 'image/jpeg' }),
    piksel: { width: 4, height: 4, rgb: new Float32Array(48).fill(128) },
  }),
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
  today?: Record<string, unknown>;
  cek?: Record<string, unknown> | { status: number; code: string };
  punches?: Array<Record<string, unknown> | { status: number; code: string }>;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message: code } }), { status });
}

function pasangMock(opsi: MockOpsi = {}) {
  gpsCalls.length = 0;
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
      watchPosition: (ok: (p: unknown) => void) => {
        gpsCalls.push('pantau');
        ok({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 10 } });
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
        const b = berikut as { status: number; code: string };
        return galat(b.code, b.status);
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

// Step 1 fixes GPS; manual Lanjutkan unlocks once the fix lands, but a strict
// inside-radius fix auto-advances to the photo step, so tolerate both.
async function keLangkahWajah() {
  const kamera = await Promise.race([
    screen.findByTestId('kamera'),
    screen.findByRole('button', { name: /lanjutkan/i }).then(async (lanjut) => {
      await waitFor(() => expect(lanjut).toBeEnabled());
      fireEvent.click(lanjut);
      return screen.findByTestId('kamera');
    }),
  ]);
  expect(kamera).toBeTruthy();
}

function panggilPunches() {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).endsWith('/hris/punches'));
}

describe('Absen', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sidikAntre.length = 0;
  });

  it('langkah 1 lokasi lalu langkah 2 kirim MASUK tercatat', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByText((_, el) => el?.textContent === 'Langkah 1 dari 2')).toBeTruthy();
    expect(await screen.findByTestId('peta')).toBeTruthy();
    expect(await screen.findByText(/lokasi ditemukan/i)).toBeTruthy();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = panggilPunches();
    expect(panggil).toHaveLength(1);
    const badan = JSON.parse(String(panggil[0]?.[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ arah: 'MASUK', lat: -6.2, lng: 106.8, akurasi: 10, model: 'sface-2021dec-int8' });
    expect(badan.descriptor).toHaveLength(128);
    expect(badan.buktiWajah).toBe('bukti-x');
    expect(typeof badan.foto).toBe('string');
  });

  it('rute kru tidak mengarah ke /siapkan', async () => {
    pasangMock();
    tampil();
    await keLangkahWajah();
    expect(screen.queryByRole('link', { name: /buka siapkan aplikasi/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
  });

  it('layanan mati: pesan persis, alasan wajib, kirim tanpa descriptor', async () => {
    pasangMock();
    const { GalatSidik } = await import('../lib/sidik');
    sidikAntre.push(new GalatSidik('layanan_mati', 'layanan_mati', 'mati'));
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(
      await screen.findByText('Pengenal wajah sedang tidak bisa dihubungi. Absen tetap bisa diajukan dengan alasan.'),
    ).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: /kirim ulang/i }));
    expect(await screen.findByText(/tulis catatan dulu/i)).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.change(screen.getByPlaceholderText(/dinas luar/i), { target: { value: 'lampu mati' } });
    fireEvent.click(screen.getByRole('button', { name: /kirim ulang/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = panggilPunches();
    expect(panggil).toHaveLength(1);
    const badan = JSON.parse(String(panggil[0]?.[1]?.body ?? '{}'));
    expect(badan.descriptor).toBeUndefined();
    expect(badan.model).toBeUndefined();
    expect(badan.buktiWajah).toBeUndefined();
    expect(badan.alasan).toBe('lampu mati');
    expect(typeof badan.foto).toBe('string');
  });

  it('fix dipakai ulang tanpa ambil GPS kedua', async () => {
    pasangMock();
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText(/wajah tidak cocok/i)).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ajukan ke atasan/i }));
    expect(await screen.findByRole('dialog', { name: /ajukan ke atasan/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /kirim pengajuan/i }));
    expect((await screen.findAllByText(/wajib memakai catatan/i)).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByPlaceholderText(/dinas luar/i), { target: { value: 'lampu redup' } });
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    expect(panggilPunches()).toHaveLength(1);
  });

  it('422 minta catatan lalu kirim ulang payload yang sama', async () => {
    pasangMock({ punches: [{ status: 422, code: 'validation_failed' }, punchValid] });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    const ulang = await screen.findByRole('button', { name: /kirim ulang/i });
    expect(await screen.findByText(/butuh catatan/i)).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/dinas luar/i), { target: { value: 'dinas luar kota' } });
    fireEvent.click(ulang);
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByRole('dialog', { name: /pulang lebih awal/i })).toBeTruthy();
    expect(await screen.findByText(/boleh pulang 17:00/i)).toBeTruthy();
    expect(await screen.findByText(/belum 9 jam/i)).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText(/tulis catatan dulu/i)).toBeTruthy();
    expect(panggilPunches()).toHaveLength(0);
    fireEvent.change(screen.getByPlaceholderText(/dinas luar/i), { target: { value: 'dinas luar' } });
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
  });

  it('di dalam area tampil hijau dan lanjutkan aktif', async () => {
    pasangMock({
      today: {
        lokasi: [{ id: 'l1', nama: 'Outlet', lat: -6.2, lng: 106.8, radius: 120, aktif: true }],
      },
    });
    tampil();
    expect(await screen.findByText(/di dalam area/i)).toBeTruthy();
    expect(await screen.findByTestId('peta')).toBeTruthy();
    await keLangkahWajah();
    expect(screen.getByTestId('kamera')).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
  });

  it('belum daftar wajah dikunci ke Daftar Wajah', async () => {
    pasangMock({ today: { wajahTerdaftar: false } });
    tampil();
    expect(await screen.findByText(/daftarkan wajah dulu/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /ke daftar wajah/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^kirim$/i })).toBeNull();
  });

  it('kamera tetap hidup selama pengiriman', async () => {
    aktifTerekam.length = 0;
    pasangMock();
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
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
    expect(screen.getByRole('button', { name: /^kirim$/i })).toBeTruthy();
  });

  it('hasil VALID: teks langsung di DOM dan bergetar pendek', async () => {
    const getarMock = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: getarMock });
    try {
      pasangMock();
      tampil();
      await keLangkahWajah();
      fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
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
      fireEvent.change(screen.getByPlaceholderText(/dinas luar/i), { target: { value: 'dinas luar' } });
      fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByRole('heading', { name: 'Absen Masuk berhasil' })).toBeTruthy();
    expect(screen.getByTestId('hasil-absen').textContent).toMatch(/08:05 WIB/);
    expect(screen.getByRole('button', { name: 'Selesai' })).toBeTruthy();
  });

  it('kirim gagal di server: drawer gagal, kembali ke kamera', async () => {
    pasangMock({ punches: [{ status: 500, code: 'server_error' }] });
    tampil();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByRole('heading', { name: 'Absen Masuk gagal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kirim ulang' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Absen Masuk gagal' })).toBeNull());
    expect(screen.getByRole('button', { name: /^kirim$/i })).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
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
});
