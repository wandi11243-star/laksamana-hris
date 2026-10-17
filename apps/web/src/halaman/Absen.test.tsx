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

vi.mock('../lib/wajah/wajah', async (impor) => ({
  ...((await impor()) as object),
  muatModel: async () => {},
  embedDariPiksel: async () => new Array(128).fill(0.1),
}));

const punch = {
  duplikat: false,
  punch: {
    id: 'k1', arah: 'MASUK', jam: '08:05', status: 'VALID', alasan_antrean: [],
  },
  wajahTerdaftar: true,
};

const today = {
  siapa: { id: 'u1', nama: 'Kru' },
  tgl: 'Sab, 17 Okt 2026',
  waktuServer: 0,
  jam: '09:47',
  shift: { kode: 'OFFICE', mulai: '10:00', selesai: '19:00', lintas_hari: false, sumber: 'jadwal', libur: 0 },
  masuk: null,
  pulang: null,
  wajahTerdaftar: true,
  lokasi: [],
  perhatian: [],
  lingkup: 'sendiri',
};

function pasangMock() {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (ok: (p: unknown) => void) =>
        ok({ coords: { latitude: -6.2, longitude: 106.8, accuracy: 10 } }),
    },
  });
  global.fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    if (String(url).endsWith('/hris/me/today')) {
      return new Response(JSON.stringify({ data: today }), { status: 200 });
    }
    if (String(url).endsWith('/hris/punches')) {
      return new Response(JSON.stringify({ data: punch }), { status: 201 });
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'x' } }), { status: 500 });
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Absen />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

// Step 1 auto-fixes GPS; Lanjutkan unlocks once the fix lands.
async function keLangkahWajah() {
  const lanjut = await screen.findByRole('button', { name: /lanjutkan/i });
  await waitFor(() => expect(lanjut).toBeEnabled());
  fireEvent.click(lanjut);
  expect(await screen.findByTestId('kamera')).toBeTruthy();
}

describe('Absen', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('langkah 1 lokasi lalu langkah 2 kirim MASUK tercatat', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByText(/langkah 1 dari 2/i)).toBeTruthy();
    expect(await screen.findByText(/lokasi ditemukan/i)).toBeTruthy();
    await keLangkahWajah();
    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));
    expect(await screen.findByText('Absen tercatat.')).toBeTruthy();
    const panggil = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).endsWith('/hris/punches'),
    );
    if (!panggil) throw new Error('fetch punches tak terpanggil.');
    expect(String(panggil[0])).toMatch(/\/hris\/punches$/);
    const badan = JSON.parse(String(panggil[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ arah: 'MASUK', lat: -6.2, lng: 106.8, model: 'sface-2021dec-int8' });
    expect(badan.descriptor).toHaveLength(128);
    expect(typeof badan.foto).toBe('string');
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
    fireEvent.click(await screen.findByDisplayValue('PULANG'));
    expect(await screen.findByRole('heading', { name: /clock out/i })).toBeTruthy();
    await keLangkahWajah();
    expect(screen.getByRole('button', { name: /^kirim$/i })).toBeTruthy();
  });
});
