import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { DaftarWajah } from './DaftarWajah';
import { PenyediaAuth } from '../lib/auth';

const { arahAntre } = vi.hoisted(() => ({ arahAntre: [] as string[] }));

vi.mock('../lib/today', () => ({ useToday: () => ({ data: undefined, isPending: false }) }));
vi.mock('../lib/wajah/Kamera', () => ({
  Kamera: (p: { videoRef?: { current: HTMLVideoElement | null }; onSiap?: (siap: boolean) => void }) => {
    if (p.videoRef) p.videoRef.current = document.createElement('video');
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

vi.mock('../lib/sidik', () => ({
  GalatSidik: class extends Error {
    jenis: string;
    kode: string;
    constructor(jenis: string, kode: string, pesan: string) {
      super(pesan);
      this.jenis = jenis;
      this.kode = kode;
    }
  },
  mintaSidik: async () => ({
    descriptor: new Array(128).fill(0.2),
    arah: arahAntre.length > 0 ? arahAntre.shift() : 'lurus',
    buktiWajah: 'bukti-x',
  }),
}));

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/daftar-wajah']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/daftar-wajah" element={<DaftarWajah />} />
            <Route path="/" element={<p>Halaman beranda</p>} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('DaftarWajah', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    arahAntre.length = 0;
  });

  it('tiga pose berturut-turut lalu kirim descriptors dan descriptor', async () => {
    arahAntre.push('lurus', 'kiri', 'kanan');
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ data: { ok: true } }), { status: 201 })) as never;
    tampil();
    const ambil1 = screen.getByRole('button', { name: /ambil foto 1 dari 3/i });
    expect(ambil1.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /ambil foto 1 dari 3/i }));
    const kedua = await screen.findByRole('button', { name: /ambil foto 2 dari 3/i });
    expect(screen.getByRole('status').textContent).toBe('Toleh sedikit ke kiri.');
    expect(document.querySelector('.panduan-pose')?.getAttribute('data-pose')).toBe('kiri');
    fireEvent.click(kedua);
    const ketiga = await screen.findByRole('button', { name: /ambil foto 3 dari 3/i });
    expect(screen.getByRole('status').textContent).toBe('Toleh sedikit ke kanan.');
    expect(document.querySelector('.panduan-pose')?.getAttribute('data-pose')).toBe('kanan');
    fireEvent.click(ketiga);
    fireEvent.click(await screen.findByRole('button', { name: /daftarkan wajah/i }));
    // Done: straight back home, not a dead-end "already enrolled" page.
    expect(await screen.findByText('Halaman beranda')).toBeTruthy();
    const panggil = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    if (!panggil) throw new Error('fetch tak terpanggil.');
    expect(String(panggil[0])).toMatch(/\/hris\/faces\/me$/);
    const badan = JSON.parse(String(panggil[1]?.body ?? '{}'));
    expect(badan).toMatchObject({ model: 'auraface-v1', consent: true });
    expect(badan.descriptors).toHaveLength(3);
    expect(badan.descriptor).toHaveLength(128);
    expect(badan.buktiWajah).toHaveLength(3);
    expect(typeof badan.foto).toBe('string');
    expect(screen.queryByRole('link', { name: /siapkan/i })).toBeNull();
  });

  it('salah arah diminta ulang tanpa maju', async () => {
    arahAntre.push('lurus', 'kanan', 'kiri');
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ data: { ok: true } }), { status: 201 })) as never;
    tampil();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /ambil foto 1 dari 3/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ambil foto 2 dari 3/i }));
    expect(await screen.findByText(/menoleh kiri/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /ambil foto 2 dari 3/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /ambil foto 2 dari 3/i }));
    expect(await screen.findByRole('button', { name: /ambil foto 3 dari 3/i })).toBeTruthy();
  });

  it('pendaftaran ditolak server: kembali ke kamera untuk foto ulang', async () => {
    arahAntre.push('lurus', 'kiri', 'kanan');
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ error: { code: 'bukti_wajah_tidak_valid', message: 'Bukti wajah tidak valid. Ambil ulang foto wajah.' } }), { status: 422 })) as never;
    tampil();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /ambil foto 1 dari 3/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ambil foto 2 dari 3/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ambil foto 3 dari 3/i }));
    fireEvent.click(await screen.findByRole('button', { name: /daftarkan wajah/i }));
    expect(await screen.findByRole('button', { name: /ambil foto 1 dari 3/i })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Bukti wajah|Ambil ulang/);
  });
});
