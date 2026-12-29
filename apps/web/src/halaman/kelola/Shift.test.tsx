import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validasiBlok } from './shift-blok';
import { Shift } from './Shift';
import { PenyediaAuth } from '../../lib/auth';

// ADR-0012 issue #27: block rules mirror the API, creating a two-block
// shift posts both blocks, and deleting a used shift offers deactivation.
describe('validasiBlok', () => {
  it('menerima dua blok berurutan', () => {
    expect(validasiBlok([{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }], false)).toBeNull();
  });

  it('menerima blok terakhir lewat tengah malam', () => {
    expect(validasiBlok([{ mulai: '08:00', selesai: '12:00' }, { mulai: '13:00', selesai: '02:00' }], false)).toBeNull();
  });

  it('menolak blok bertumpuk', () => {
    expect(validasiBlok([{ mulai: '08:00', selesai: '12:00' }, { mulai: '11:00', selesai: '15:00' }], false)).toBe(
      'Blok harus berurutan dan tidak bertumpuk; hanya blok terakhir boleh lewat tengah malam.',
    );
  });

  it('menolak blok awal lewat tengah malam', () => {
    expect(validasiBlok([{ mulai: '18:00', selesai: '02:00' }, { mulai: '08:00', selesai: '12:00' }], false)).toBe(
      'Blok harus berurutan dan tidak bertumpuk; hanya blok terakhir boleh lewat tengah malam.',
    );
  });

  it('menolak mulai sama dengan selesai dan jam jelek', () => {
    expect(validasiBlok([{ mulai: '08:00', selesai: '08:00' }], false)).toBe(
      'Jam blok 1 harus HH:MM dan mulai tidak sama dengan selesai.',
    );
    expect(validasiBlok([{ mulai: '25:00', selesai: '26:00' }], false)).toBe(
      'Jam blok 1 harus HH:MM dan mulai tidak sama dengan selesai.',
    );
  });

  it('menolak lebih dari 3 blok dan blok pada shift libur', () => {
    const empat = [
      { mulai: '00:00', selesai: '06:00' },
      { mulai: '06:00', selesai: '12:00' },
      { mulai: '12:00', selesai: '18:00' },
      { mulai: '18:00', selesai: '23:00' },
    ];
    expect(validasiBlok(empat, false)).toBe('Shift butuh 1 sampai 3 blok jam.');
    expect(validasiBlok([{ mulai: '08:00', selesai: '12:00' }], true)).toBe('Shift libur tidak punya jam.');
    expect(validasiBlok([], true)).toBeNull();
  });
});

const split = {
  kode: 'SPLIT1', nama: 'Split 1', warna: '#8B6914', mulai: '11:00', selesai: '23:00',
  blok: [{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }],
  libur: false, divisi: [], aktif: true, urutan: 10, terkunci: false,
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

function pasangMock(hapus?: Response, data: typeof split[] = [split]) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
    if (u.includes('/hris/kelola/shift/SPLIT1') && init?.method === 'DELETE') {
      return hapus ?? json({ dihapus: true });
    }
    if (u.includes('/hris/kelola/shift')) return json(data);
    if (u.includes('/hris/kelola/divisi')) return json([]);
    return galat('unknown', 'unknown', 500);
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Shift />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function panggil(method: string, akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1] as RequestInit | undefined)?.method === method && String(c[0]).includes(akhir),
  );
}

describe('Shift', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps a legacy SPLIT single range intact until the user chooses multiple blocks', async () => {
    const lama = { ...split, kode: 'SPLIT', nama: 'Split', mulai: '11:00', selesai: '23:00', blok: [{ mulai: '11:00', selesai: '23:00' }] };
    pasangMock(undefined, [lama]);
    tampil();
    expect(await screen.findByText(/Belum diatur sebagai beberapa blok/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ubah' }));
    expect(await screen.findByText(/jam lama tidak dipecah otomatis/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Satu rentang' }).getAttribute('aria-pressed')).toBe('true');
    expect((screen.getByLabelText('Mulai 1') as HTMLInputElement).value).toBe('11:00');
    expect(screen.queryByLabelText('Mulai 2')).toBeNull();
    expect(panggil('PATCH', '/hris/kelola/shift/SPLIT')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Beberapa blok' }));
    expect((await screen.findByLabelText('Mulai 2') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Selesai 2') as HTMLInputElement).value).toBe('');
  });

  it('shows an active SPLIT warning and opens that shift editor', async () => {
    const legacy = { ...split, kode: 'SPLIT', nama: 'Split', mulai: '11:00', selesai: '23:00', blok: [{ mulai: '11:00', selesai: '23:00' }] };
    pasangMock(undefined, [legacy]);
    tampil();
    expect(await screen.findByText(/Shift SPLIT belum punya 2 blok/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Atur SPLIT' }));
    expect(await screen.findByRole('heading', { name: 'Ubah Split' })).toBeTruthy();
  });

  it('daftar menampilkan tiap blok dan cakupan divisi', async () => {
    pasangMock();
    tampil();
    expect(await screen.findByText('Split 1')).toBeTruthy();
    expect(await screen.findByText('11.00–15.00 · 18.00–23.00 · Beberapa blok · Semua divisi')).toBeTruthy();
  });

  it('mengirim toleransi dan jam fleksibel, dan menampilkannya di daftar', async () => {
    const office = {
      ...split, kode: 'OFFICE', nama: 'Office', mulai: '10:00', selesai: '19:00',
      blok: [{ mulai: '10:00', selesai: '19:00' }], toleransi: null, fleksibel_menit: null,
    };
    pasangMock(undefined, [office, { ...office, kode: 'OFFICE1', nama: 'Office 1', toleransi: 0, fleksibel_menit: 540 }] as never);
    tampil();
    expect(await screen.findByText(/Toleransi telat 0 menit · Fleksibel 9 jam/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Ubah' })[0] as HTMLElement);
    fireEvent.change(await screen.findByLabelText(/Toleransi telat/), { target: { value: '9' } });
    expect(screen.getByText(/Tidak aktif: telat dan jam pulang mengikuti jam shift/)).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Aktifkan jam fleksibel' }));
    expect((screen.getByLabelText(/Lama kerja dari absen masuk/) as HTMLInputElement).value).toBe('9');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(panggil('PATCH', '/hris/kelola/shift/OFFICE')).toHaveLength(1));
    const isi = JSON.parse(String((panggil('PATCH', '/hris/kelola/shift/OFFICE')[0]?.[1] as RequestInit).body));
    expect(isi).toMatchObject({ toleransi: 9, fleksibel_menit: 540 });
  });

  it('mematikan toggle fleksibel mengembalikan shift ke jamnya sendiri', async () => {
    const office = {
      ...split, kode: 'OFFICE', nama: 'Office', mulai: '10:00', selesai: '19:00',
      blok: [{ mulai: '10:00', selesai: '19:00' }], toleransi: 9, fleksibel_menit: 540,
    };
    pasangMock(undefined, [office] as never);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    const toggle = await screen.findByRole('switch', { name: 'Aktifkan jam fleksibel' });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    fireEvent.click(toggle);
    expect(screen.queryByLabelText(/Lama kerja dari absen masuk/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(panggil('PATCH', '/hris/kelola/shift/OFFICE')).toHaveLength(1));
    const isi = JSON.parse(String((panggil('PATCH', '/hris/kelola/shift/OFFICE')[0]?.[1] as RequestInit).body));
    expect(isi).toMatchObject({ toleransi: 9, fleksibel_menit: null });
  });

  it('menolak toleransi di luar 0 sampai 120', async () => {
    pasangMock();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    expect(screen.queryByRole('switch', { name: 'Aktifkan jam fleksibel' })).toBeNull();
    fireEvent.change(await screen.findByLabelText(/Toleransi telat/), { target: { value: '121' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    expect(await screen.findByText('Toleransi telat harus angka 0 sampai 120 menit.')).toBeTruthy();
    expect(panggil('PATCH', '/hris/kelola/shift')).toHaveLength(0);
  });

  it('buat shift dua blok mengirim kedua blok', async () => {
    pasangMock();
    tampil();
    await waitFor(() => expect(screen.getByText('Split 1')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Tambah shift' }));
    fireEvent.change(await screen.findByLabelText('Nama'), { target: { value: 'Split Malam' } });
    fireEvent.change(screen.getByLabelText('Mulai 1'), { target: { value: '11:00' } });
    fireEvent.change(screen.getByLabelText('Selesai 1'), { target: { value: '15:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Beberapa blok' }));
    fireEvent.change(screen.getByLabelText('Mulai 2'), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText('Selesai 2'), { target: { value: '23:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan shift' }));
    await waitFor(() => expect(panggil('POST', '/hris/kelola/shift')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('POST', '/hris/kelola/shift')[0]?.[1]?.body ?? '{}'));
    expect(badan.blok).toEqual([
      { mulai: '11:00', selesai: '15:00' },
      { mulai: '18:00', selesai: '23:00' },
    ]);
    expect(await screen.findByText('Shift tersimpan.')).toBeTruthy();
  });

  it('hapus shift yang dipakai menawarkan nonaktifkan', async () => {
    pasangMock(galat('shift_dipakai', 'Shift sudah pernah dipakai di jadwal. Nonaktifkan saja.', 409));
    tampil();
    await waitFor(() => expect(screen.getByText('Split 1')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yakin hapus?' }));
    expect(await screen.findByRole('button', { name: 'Nonaktifkan' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nonaktifkan' }));
    await waitFor(() => expect(panggil('PATCH', '/hris/kelola/shift/SPLIT1')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('PATCH', '/hris/kelola/shift/SPLIT1')[0]?.[1]?.body ?? '{}'));
    expect(badan).toEqual({ aktif: false });
    expect(await screen.findByText('Shift dinonaktifkan.')).toBeTruthy();
  });
});
