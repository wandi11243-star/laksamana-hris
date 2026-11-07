import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollKlaim } from './PayrollKlaim';
import { PenyediaAuth } from '../../lib/auth';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

const KLAIM_BARU = {
  id: 'k1',
  nama: 'Kru Satu',
  user_id: 'u1',
  tanggal: '2026-11-05',
  kategori: 'parkir',
  nominal: 25000,
  struk_nama: 'struk-1.jpg',
  ada_struk: true,
  struk_url: '/api/v1/hris/klaim/k1/struk',
  status: 'MENUNGGU_KEPALA',
  bulan_run: '2026-11',
};

const KLAIM_LAMA = {
  id: 'k2',
  nama: 'Kru Dua',
  user_id: 'u2',
  tanggal: '2026-11-03',
  kategori: 'BBM',
  nominal: 50000,
  struk_nama: 'lama.jpg',
  ada_struk: false,
  struk_url: null,
  status: 'MENUNGGU_HR',
  bulan_run: '2026-11',
};

const KLAIM_SELESAI = {
  id: 'k3',
  nama: 'Kru Tiga',
  user_id: 'u3',
  tanggal: '2026-11-01',
  kategori: 'medis',
  nominal: 75000,
  struk_nama: 'medis.jpg',
  ada_struk: true,
  struk_url: '/api/v1/hris/klaim/k3/struk',
  status: 'DISETUJUI',
  bulan_run: '2026-11',
};

describe('PayrollKlaim', () => {
  const buatUrl = vi.fn((): string => 'blob:struk-kelola');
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

  function tampil(barisAwal = [KLAIM_BARU, KLAIM_LAMA, KLAIM_SELESAI]) {
    let daftar = [...barisAwal];
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === 'POST' && u.includes('/hris/klaim/')) {
        const body = JSON.parse(String(init.body));
        const id = u.split('/hris/klaim/')[1]?.split('/')[0];
        const target = daftar.find((d) => d.id === id) ?? KLAIM_BARU;
        const baru = {
          ...target,
          status: body.status === 'DISETUJUI' ? 'DISETUJUI' : 'DITOLAK',
        };
        daftar = daftar.map((d) => (d.id === id ? baru : d));
        return json(baru);
      }
      if (u.includes('/struk')) {
        return new Response(new Blob(['foto-struk'], { type: 'image/jpeg' }), { status: 200 });
      }
      if (u.includes('/hris/klaim')) {
        return json(daftar);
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
      return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <PayrollKlaim />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    return f;
  }

  it('menampilkan Periksa struk untuk klaim berfoto dan Tanpa foto struk (klaim lama) dengan text-steel tanpa memuat foto sebelum dibuka', async () => {
    const f = tampil();
    expect(await screen.findByText('Kru Satu · Parkir')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Periksa struk' })).toBeTruthy();

    const teksLama = screen.getByText('Tanpa foto struk (klaim lama)');
    expect(teksLama.className).toContain('text-steel');
    expect(teksLama.className).not.toContain('text-stone');

    // Photo is not fetched before opening the sheet
    expect(f.mock.calls.some(([u]) => String(u).includes('/struk'))).toBe(false);
  });

  it('panel Periksa struk memuat foto, bisa menyetujui, dan memindahkan fokus ke pesan status ok setelah tutup', async () => {
    const f = tampil([KLAIM_BARU]);
    const tombolPeriksa = await screen.findByRole('button', { name: 'Periksa struk' });
    fireEvent.click(tombolPeriksa);

    const dialog = await screen.findByRole('dialog', { name: 'Struk · Kru Satu · Parkir' });
    expect(await within(dialog).findByAltText('Foto struk Parkir tanggal 2026-11-05 senilai Rp25.000')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /setuju \(kepala\)/i }));

    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const statusOk = await screen.findByText('Klaim Kru Satu diteruskan.');
    await waitFor(() => expect(document.activeElement).toBe(statusOk));
    expect(cabutUrl).toHaveBeenCalledWith('blob:struk-kelola');
  });

  it('menolak dari dalam panel wajib mengisi Alasan untuk kru tanpa membuka modal kedua, mengecilkan foto di HP tanpa memuat ulang atau mereset zoom', async () => {
    const f = tampil([KLAIM_BARU]);
    fireEvent.click(await screen.findByRole('button', { name: 'Periksa struk' }));

    const dialog = await screen.findByRole('dialog', { name: 'Struk · Kru Satu · Parkir' });
    const img = await within(dialog).findByAltText('Foto struk Parkir tanggal 2026-11-05 senilai Rp25.000');
    const kotakFoto = img.parentElement!;

    expect(kotakFoto.className).toContain('max-h-[50dvh]');
    expect(kotakFoto.className).toContain('md:max-h-[65dvh]');

    // Activate 2x zoom before opening reject form
    fireEvent.click(within(dialog).getByRole('button', { name: 'Perbesar 2×' }));
    expect(within(dialog).getByRole('button', { name: 'Ukuran pas' })).toHaveAttribute('aria-pressed', 'true');
    const hitunganFetchStrukSebelum = f.mock.calls.filter(([u]) => String(u).includes('/struk')).length;
    expect(hitunganFetchStrukSebelum).toBe(1);

    fireEvent.click(within(dialog).getByRole('button', { name: /^tolak$/i }));

    // Still only one dialog open, photo remains the exact same DOM node, zoom state is preserved, and photo is not refetched
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    const imgSetelah = within(dialog).getByAltText('Foto struk Parkir tanggal 2026-11-05 senilai Rp25.000');
    expect(imgSetelah).toBe(img);
    expect(within(dialog).getByRole('button', { name: 'Ukuran pas' })).toHaveAttribute('aria-pressed', 'true');
    expect(f.mock.calls.filter(([u]) => String(u).includes('/struk')).length).toBe(1);
    expect(kotakFoto.className).toContain('max-h-[24dvh]');
    expect(kotakFoto.className).toContain('md:max-h-[65dvh]');

    const kirimPenolakan = within(dialog).getByRole('button', { name: 'Kirim penolakan' });
    expect(kirimPenolakan).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText('Alasan untuk kru'), {
      target: { value: 'Nominal struk tidak cocok' },
    });
    expect(kirimPenolakan).toBeEnabled();

    fireEvent.click(kirimPenolakan);

    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(true));
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    expect(String(post[0])).toContain('/hris/klaim/k1/kepala');
    expect(JSON.parse(String(post[1]?.body))).toEqual({
      status: 'DITOLAK',
      nota: 'Nominal struk tidak cocok',
    });
  });

  it('daftar Sudah diputus menyediakan akses Lihat struk tanpa tombol putusan', async () => {
    tampil([KLAIM_SELESAI]);
    const lihat = await screen.findByRole('button', { name: 'Lihat struk' });
    fireEvent.click(lihat);

    const dialog = await screen.findByRole('dialog', { name: 'Struk · Kru Tiga · Medis' });
    expect(await within(dialog).findByAltText('Foto struk Medis tanggal 2026-11-01 senilai Rp75.000')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /setuju/i })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /tolak/i })).toBeNull();
  });

  it('respons foto lama yang datang telat tidak menimpa klaim yang baru dibuka', async () => {
    let selesaikanK1: ((r: Response) => void) | null = null;
    buatUrl.mockImplementationOnce(() => 'blob:k3').mockImplementationOnce(() => 'blob:k1-telat');

    const f = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes('/hris/klaim/k1/struk')) {
        return new Promise<Response>((selesai) => {
          selesaikanK1 = selesai;
        });
      }
      if (u.includes('/hris/klaim/k3/struk')) {
        return new Response(new Blob(['k3'], { type: 'image/jpeg' }), { status: 200 });
      }
      if (u.includes('/hris/klaim')) {
        return json([KLAIM_BARU, KLAIM_SELESAI]);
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
      return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <PayrollKlaim />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Periksa struk' }));
    expect(await screen.findByText('Memuat foto struk…')).toBeTruthy();

    // Close k1 and open k3 before k1 finishes
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lihat struk' }));
    const imgK3 = await screen.findByAltText('Foto struk Medis tanggal 2026-11-01 senilai Rp75.000');
    expect(imgK3).toHaveAttribute('src', 'blob:k3');

    // Now k1 resolves late
    selesaikanK1!(new Response(new Blob(['k1'], { type: 'image/jpeg' }), { status: 200 }));
    await new Promise((r) => setTimeout(r, 20));

    // Still showing k3, and createObjectURL was only called once (for k3)
    expect(screen.getByAltText('Foto struk Medis tanggal 2026-11-01 senilai Rp75.000')).toHaveAttribute('src', 'blob:k3');
    expect(buatUrl).toHaveBeenCalledTimes(1);
  });

  it('menampilkan galat putusan di dalam panel tanpa duplikasi, mempertahankan nota penolakan, dan membersihkan galat saat panel dibuka kembali', async () => {
    const f = tampil([KLAIM_BARU]);
    f.mockImplementation(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === 'POST' && u.includes('/hris/klaim/')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'run_terkunci',
              message: 'Run payroll bulan ini sudah terkunci. Klaim tidak bisa diputus lagi.',
            },
          }),
          { status: 409 },
        );
      }
      if (u.includes('/struk')) {
        return new Response(new Blob(['foto-struk'], { type: 'image/jpeg' }), { status: 200 });
      }
      if (u.includes('/hris/klaim')) {
        return json([KLAIM_BARU]);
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
      return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Periksa struk' }));
    const dialog = await screen.findByRole('dialog', { name: 'Struk · Kru Satu · Parkir' });
    await within(dialog).findByAltText('Foto struk Parkir tanggal 2026-11-05 senilai Rp25.000');

    fireEvent.click(within(dialog).getByRole('button', { name: /^tolak$/i }));
    const isianNota = within(dialog).getByLabelText('Alasan untuk kru');
    fireEvent.change(isianNota, { target: { value: 'Struk terpotong dan nominal tidak jelas' } });

    const tombolKirim = within(dialog).getByRole('button', { name: 'Kirim penolakan' });
    fireEvent.click(tombolKirim);

    const galatPanel = await within(dialog).findByRole('alert');
    expect(galatPanel.textContent).toBe('Run payroll bulan ini sudah terkunci. Klaim tidak bisa diputus lagi.');
    expect(galatPanel.className).toContain('text-coral-dark');
    // Error is placed directly above the action buttons container inside the panel
    expect(galatPanel.nextElementSibling?.contains(tombolKirim)).toBe(true);
    // Only one alert in the entire document (not duplicated behind the modal)
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // Rejection note stays intact when submission fails
    expect((within(dialog).getByLabelText('Alasan untuk kru') as HTMLTextAreaElement).value).toBe(
      'Struk terpotong dan nominal tidak jelas',
    );

    // Close and reopen the panel: stale error is cleared
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tutup' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Periksa struk' }));
    const dialogBaru = await screen.findByRole('dialog', { name: 'Struk · Kru Satu · Parkir' });
    expect(within(dialogBaru).queryByRole('alert')).toBeNull();
  });

  it('mempertahankan fokus akhir pada pesan status ok setelah panel tertutup, fokus pemulihan dialog berjalan, dan daftar disegarkan', async () => {
    let daftar = [{ ...KLAIM_BARU, status: 'MENUNGGU_KEPALA' }];
    let selesaikanRefetch: (r: Response) => void = () => {};

    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (init?.method === 'POST' && u.includes('/hris/klaim/')) {
        daftar = [{ ...KLAIM_BARU, status: 'MENUNGGU_HR' }];
        return json(daftar[0]);
      }
      if (u.includes('/struk')) {
        return new Response(new Blob(['foto-struk'], { type: 'image/jpeg' }), { status: 200 });
      }
      if (u.includes('/hris/klaim')) {
        if (daftar[0]?.status === 'MENUNGGU_HR') {
          return new Promise<Response>((selesai) => {
            selesaikanRefetch = selesai;
          });
        }
        return json(daftar);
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
      return json({ lingkup: 'semua', bolehKelola: true, perhatian: [] });
    });
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={qc}>
          <PenyediaAuth>
            <PayrollKlaim />
          </PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    const pemicu = await screen.findByRole('button', { name: 'Periksa struk' });
    pemicu.focus();
    expect(document.activeElement).toBe(pemicu);
    fireEvent.click(pemicu);

    const dialog = await screen.findByRole('dialog', { name: 'Struk · Kru Satu · Parkir' });
    await within(dialog).findByAltText('Foto struk Parkir tanggal 2026-11-05 senilai Rp25.000');

    // Keep focus on the dialog when Setuju is triggered, and simulate the exit
    // animation completing after okRef.focus() has already run by focusing the
    // DialogTrigger's hidden focus-restoration target inside the document.
    dialog.focus();
    const pemicuTersembunyi = Array.from(document.querySelectorAll<HTMLButtonElement>('button.sr-only[tabindex="-1"]')).at(-1);
    fireEvent.click(within(dialog).getByRole('button', { name: /setuju \(kepala\)/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // When exit animation finishes, React Aria focuses the DialogTrigger target:
    pemicuTersembunyi?.focus();
    await new Promise((r) => setTimeout(r, 30));

    // Resolve the list refetch where the row disappears from the queue
    selesaikanRefetch(json([{ ...KLAIM_BARU, status: 'DISETUJUI' }]));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Periksa struk' })).toBeNull());
    await new Promise((r) => setTimeout(r, 30));

    const statusOk = screen.getByText('Klaim Kru Satu diteruskan.');
    expect(statusOk.getAttribute('role')).toBe('status');
    expect(document.activeElement).toBe(statusOk);
  });
});
