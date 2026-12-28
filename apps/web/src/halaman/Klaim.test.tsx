import { type RefObject } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Klaim } from './Klaim';
import { PenyediaAuth } from '../lib/auth';
import * as KameraMod from '../lib/wajah/Kamera';

vi.mock('../lib/wajah/Kamera', () => ({
  Kamera: ({ videoRef }: { videoRef?: RefObject<HTMLVideoElement | null> }) => (
    <video
      data-testid="kamera-mock"
      ref={(el) => {
        if (videoRef) videoRef.current = el;
      }}
    />
  ),
  jepret: vi.fn(async () => ({
    blob: new Blob(['foto-kamera'], { type: 'image/jpeg' }),
    piksel: { width: 10, height: 10, data: new Uint8Array(300) },
  })),
}));

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

const RIWAYAT_BARU = {
  id: 'k-baru',
  nama: 'Kru Satu',
  user_id: 'u1',
  tanggal: '2026-11-05',
  kategori: 'parkir',
  nominal: 25000,
  struk_nama: 'struk.jpg',
  ada_struk: true,
  struk_url: '/api/v1/hris/klaim/k-baru/struk',
  status: 'MENUNGGU_KEPALA',
  bulan_run: '2026-11',
};

const RIWAYAT_LAMA = {
  id: 'k-lama',
  nama: 'Kru Satu',
  user_id: 'u1',
  tanggal: '2026-10-12',
  kategori: 'BBM',
  nominal: 50000,
  struk_nama: 'lama.jpg',
  ada_struk: false,
  struk_url: null,
  status: 'DISETUJUI',
  bulan_run: '2026-10',
};

describe('Klaim', () => {
  const buatUrl = vi.fn((): string => 'blob:struk-uji');
  const cabutUrl = vi.fn();

  beforeEach(() => {
    localStorage.setItem('hris_token', 'tes');
    URL.createObjectURL = buatUrl as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = cabutUrl;
    buatUrl.mockClear();
    cabutUrl.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function tampil(opsi?: { statusStruk?: number }) {
    let hitunganStruk = 0;
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === 'POST' && u.includes('/hris/klaim')) {
        return json(RIWAYAT_BARU);
      }
      if (u.includes('/hris/klaim/saya')) {
        return json([RIWAYAT_BARU, RIWAYAT_LAMA]);
      }
      if (u.includes('/hris/klaim/k-baru/struk')) {
        hitunganStruk += 1;
        const st = opsi?.statusStruk && hitunganStruk === 1 ? opsi.statusStruk : 200;
        return new Response(new Blob(['biner-struk'], { type: 'image/jpeg' }), { status: st });
      }
      if (u.includes('/payroll/pengaturan/kru')) {
        return json({
          tarifLemburJam: 10000,
          maksLemburJamHari: 4,
          overtimeLeaveJam: 8,
          overtimeLeaveBerlakuBulan: 1,
          plafonKlaim: { BBM: 300000, parkir: 200000, ATK: 100000, medis: 500000, dinas: 500000 },
        });
      }
      return json({});
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Klaim />
        </PenyediaAuth>
      </QueryClientProvider>,
    );
    return f;
  }

  function siapkanKanvasGaleri() {
    const asli = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = asli(tag);
      if (tag === 'canvas') {
        const kanvas = el as HTMLCanvasElement;
        vi.spyOn(kanvas, 'getContext').mockReturnValue({
          drawImage: vi.fn(),
        } as unknown as CanvasRenderingContext2D);
        kanvas.toBlob = (cb) => cb(new Blob(['galeri-jpeg'], { type: 'image/jpeg' }));
      }
      return el;
    });
    const AsliImage = window.Image;
    vi.spyOn(window, 'Image').mockImplementation(function () {
      const img = new AsliImage();
      Object.defineProperty(img, 'naturalWidth', { value: 2400 });
      Object.defineProperty(img, 'naturalHeight', { value: 1800 });
      setTimeout(() => img.onload?.(new Event('load')), 0);
      return img;
    } as unknown as typeof Image);
  }

  it('mengirim klaim beserta base64 struk dan mengganti idempotency_key saat Ganti foto diklik', async () => {
    siapkanKanvasGaleri();
    const f = tampil();

    const inputNominal = await screen.findByPlaceholderText('Contoh: 50.000');
    fireEvent.change(inputNominal, { target: { value: '25000' } });

    const inputBerkas = document.getElementById('struk-klaim') as HTMLInputElement;
    const berkas1 = new File(['isi-1'], 'parkir-1.png', { type: 'image/png' });
    fireEvent.change(inputBerkas, { target: { files: [berkas1] } });

    expect(await screen.findByAltText('Pratinjau struk parkir-1.jpg')).toBeTruthy();

    // Capture the first key by submitting, or test Ganti foto directly:
    // Let's test Ganti foto mints a new key by spying on crypto.randomUUID.
    const spyUuid = vi.spyOn(crypto, 'randomUUID');
    spyUuid.mockReturnValueOnce('00000000-0000-4000-8000-000000000099');

    fireEvent.click(screen.getByRole('button', { name: 'Ganti' }));
    expect(spyUuid).toHaveBeenCalledOnce();

    // Attach second photo and submit
    const berkas2 = new File(['isi-2'], 'parkir-2.jpg', { type: 'image/jpeg' });
    fireEvent.change(inputBerkas, { target: { files: [berkas2] } });
    expect(await screen.findByAltText('Pratinjau struk parkir-2.jpg')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /tinjau & kirim/i }));
    expect(await screen.findByRole('dialog', { name: 'Kirim klaim?' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^kirim$/i }));

    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    const body = JSON.parse(String(post[1]?.body));
    expect(body).toMatchObject({
      kategori: 'parkir',
      nominal: 25000,
      struk_nama: 'parkir-2.jpg',
      idempotency_key: '00000000-0000-4000-8000-000000000099',
    });
    expect(typeof body.struk).toBe('string');
    expect(body.struk.length).toBeGreaterThan(0);
  });

  it('kamera memanggil jepret dengan lebar 1600', async () => {
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Foto struk' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Jepret struk' }));
    await waitFor(() => expect(KameraMod.jepret).toHaveBeenCalledWith(expect.any(HTMLVideoElement), 1600));
    expect(await screen.findByAltText(/Pratinjau struk struk-/)).toBeTruthy();
  });

  it('riwayat menampilkan klaim lama tanpa tombol lihat struk, dan memuat/coba lagi foto struk klaim baru', async () => {
    tampil({ statusStruk: 500 });

    expect(await screen.findByText('Tanpa foto struk (klaim lama)')).toBeTruthy();
    const tombolLihat = screen.getByRole('button', { name: 'Lihat struk' });
    fireEvent.click(tombolLihat);

    expect(await screen.findByRole('dialog', { name: 'Struk · Parkir' })).toBeTruthy();
    expect(await screen.findByRole('alert')).toHaveTextContent('Gagal memuat foto struk.');

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    const img = await screen.findByAltText('Foto struk Parkir tanggal 2026-11-05 senilai Rp25.000');
    expect(img).toHaveAttribute('src', 'blob:struk-uji');
    expect(img.parentElement?.className).toContain('max-h-[50dvh]');
    expect(img.parentElement?.className).not.toContain('md:max-h-[65dvh]');

    const tombolZoom = screen.getByRole('button', { name: 'Perbesar 2×' });
    expect(tombolZoom).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(tombolZoom);
    expect(screen.getByRole('button', { name: 'Ukuran pas' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('menampilkan pesan jelas saat berkas galeri gagal didecode', async () => {
    const AsliImage = window.Image;
    vi.spyOn(window, 'Image').mockImplementation(function () {
      const img = new AsliImage();
      setTimeout(() => img.onerror?.(new Event('error')), 0);
      return img;
    } as unknown as typeof Image);
    tampil();

    await screen.findByPlaceholderText('Contoh: 50.000');
    const inputBerkas = document.getElementById('struk-klaim') as HTMLInputElement;
    const berkasRusak = new File(['rusak'], 'rusak.jpg', { type: 'image/jpeg' });
    fireEvent.change(inputBerkas, { target: { files: [berkasRusak] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Foto struk tidak bisa dibuka. Pilih foto JPG atau PNG yang jelas.');
  });
});
