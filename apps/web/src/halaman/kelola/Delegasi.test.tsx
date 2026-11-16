import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Delegasi } from './Delegasi';
import { PenjagaPayroll } from './PenjagaPayroll';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';
import { galat } from '../../lib/test-galat';
import { hariIniWib } from '../../lib/tanggal-wib';

vi.mock('../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), del: vi.fn(), halaman: vi.fn() },
    sesiMati: () => false,
  };
});

function geser(hari: number): string {
  const [t, b, h] = hariIniWib().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(t, b - 1, h + hari)).toISOString().slice(0, 10);
}

const aktif = {
  id: 'd1', divisi: 'bar', divisi_id: 'dv1', divisi_nama: 'Bar', kepala_user_id: 'u-arif', kepala_nama: 'Arif',
  wakil_user_id: 'u-budi', wakil_nama: 'Budi', mulai: geser(-1), sampai: geser(2), alasan: 'Cuti tahunan Arif',
  status: 'AKTIF', dibuat_oleh: 'HR Uji', dibatalkan_at: null, dibatalkan_oleh: null, alasan_batal: null, berubah: 1,
};

const mendatang = {
  ...aktif, id: 'd2', divisi: 'kitchen', divisi_nama: 'Kitchen', kepala_nama: 'Sari', wakil_nama: 'Dewi',
  mulai: geser(5), sampai: geser(8), alasan: 'Dinas luar', status: 'AKAN_DATANG',
};

const kepala = [
  {
    divisi: 'bar', divisi_id: 'dv1', nama: 'Bar', jenis: 'FNB', delegasi_aktif: [],
    kepala: [{ user_id: 'u-arif', nama: 'Arif', cuti_hari_ini: false, cuti_mendatang: [{ jenis: 'CUTI', dari: geser(3), sampai: geser(5) }] }],
  },
  {
    divisi: 'kitchen', divisi_id: 'dv2', nama: 'Kitchen', jenis: 'FNB', delegasi_aktif: [],
    kepala: [
      { user_id: 'u-sari', nama: 'Sari', cuti_hari_ini: true, cuti_mendatang: [] },
      { user_id: 'u-rudi', nama: 'Rudi', cuti_hari_ini: false, cuti_mendatang: [] },
    ],
  },
];

function pasang(lingkup = 'semua') {
  (klien.get as Mock).mockImplementation(async (url: string) => {
    if (url === '/hris/me/today') return { lingkup, siapa: { id: 'hr1', nama: 'HR Uji' }, perhatian: [] };
    if (url === '/hris/kelola/delegasi?status=aktif') return [aktif];
    if (url === '/hris/kelola/delegasi?status=mendatang') return [mendatang];
    if (url === '/hris/kelola/delegasi?status=selesai') return [];
    if (url === '/hris/kelola/delegasi/kepala') return kepala;
    if (url === '/hris/pengguna') {
      return { pengguna: [{ id: 'u-budi', nama: 'Budi', divisi: 'Bar' }, { id: 'u-arif', nama: 'Arif', divisi: 'Bar' }] };
    }
    throw new Error(`unexpected ${url}`);
  });
  (klien.post as Mock).mockResolvedValue({ ...aktif, id: 'baru' });
}

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'HR Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/delegasi']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/" element={<p>Beranda kru.</p>} />
            <Route path="/kelola/delegasi" element={<PenjagaPayroll><Delegasi /></PenjagaPayroll>} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function isiWakil() {
  const dialog = await screen.findByRole('dialog', { name: 'Buat delegasi' });
  const orang = within(dialog).getByRole('combobox', { name: 'Wakil' });
  await waitFor(() => expect((orang as HTMLInputElement).disabled).toBe(false));
  fireEvent.focus(orang);
  fireEvent.change(orang, { target: { value: 'Budi' } });
  fireEvent.click(within(dialog).getByRole('button', { name: /Buka pilihan wakil/ }));
  fireEvent.click(await screen.findByRole('option', { name: /^Budi/ }));
  return dialog;
}

describe('Delegasi persetujuan', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan delegasi aktif dan berganti filter ke Mendatang', async () => {
    pasang();
    tampil();
    expect(await screen.findByText('Arif → Budi')).toBeTruthy();
    expect(screen.getByText('Bar')).toBeTruthy();
    expect(screen.getByText('Cuti tahunan Arif')).toBeTruthy();
    expect(screen.getByText('Sisa 3 hari')).toBeTruthy();
    expect(screen.getByText(/Wakil tidak melihat data tim/)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Mendatang' }));
    expect(await screen.findByText('Sari → Dewi')).toBeTruthy();
    expect(screen.getByText('Mulai 5 hari lagi')).toBeTruthy();
    expect((klien.get as Mock).mock.calls.some(([u]) => u === '/hris/kelola/delegasi?status=mendatang')).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: 'Selesai' }));
    expect(await screen.findByText(/Belum ada delegasi yang selesai/)).toBeTruthy();
  });

  it('membatalkan lewat konfirmasi dan memuat ulang daftar', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Batalkan delegasi Bar/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Batalkan delegasi' });
    expect((klien.post as Mock)).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Alasan/ }), { target: { value: 'Arif tidak jadi cuti' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, batalkan delegasi' }));
    await waitFor(() => expect(klien.post).toHaveBeenCalledWith('/hris/kelola/delegasi/d1/batal', { alasan: 'Arif tidak jadi cuti' }));
    expect(await screen.findByText('Delegasi Bar dibatalkan.')).toBeTruthy();
  });

  it('form menahan isian kosong, mengisi periode dari cuti Kepala, dan mengirim payload', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Buat delegasi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Buat delegasi' });
    await waitFor(() => expect((within(dialog).getByRole('combobox', { name: 'Divisi' }) as HTMLSelectElement).disabled).toBe(false));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan delegasi' }));
    expect(await within(dialog).findByText('Pilih divisi dan Kepala yang diwakili.')).toBeTruthy();
    expect(klien.post).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Divisi' }), { target: { value: 'bar' } });
    expect((within(dialog).getByRole('combobox', { name: 'Kepala yang diwakili' }) as HTMLSelectElement).value).toBe('u-arif');
    expect((within(dialog).getByLabelText('Mulai') as HTMLInputElement).value).toBe(geser(3));
    expect((within(dialog).getByLabelText(/Sampai/) as HTMLInputElement).value).toBe(geser(5));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan delegasi' }));
    expect(await within(dialog).findByText('Pilih wakil.')).toBeTruthy();

    await isiWakil();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan delegasi' }));
    expect(await within(dialog).findByText('Isi alasan delegasi.')).toBeTruthy();

    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Alasan' }), { target: { value: '  Cuti tahunan Arif  ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan delegasi' }));
    await waitFor(() => expect(klien.post).toHaveBeenCalledWith('/hris/kelola/delegasi', {
      divisi: 'bar', kepala_user_id: 'u-arif', wakil_user_id: 'u-budi', mulai: geser(3), sampai: geser(5), alasan: 'Cuti tahunan Arif',
    }));
    expect(await screen.findByText('Delegasi dibuat: Budi mewakili Arif (Bar).')).toBeTruthy();
  });

  it('menunjukkan petunjuk sedang cuti dan menolak periode lebih dari 60 hari', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Buat delegasi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Buat delegasi' });
    await waitFor(() => expect((within(dialog).getByRole('combobox', { name: 'Divisi' }) as HTMLSelectElement).disabled).toBe(false));
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Divisi' }), { target: { value: 'kitchen' } });
    expect(within(dialog).getByRole('option', { name: 'Sari (sedang cuti)' })).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Kepala yang diwakili' }), { target: { value: 'u-sari' } });
    expect(within(dialog).getByText(/Sari sedang cuti/)).toBeTruthy();

    await isiWakil();
    fireEvent.change(within(dialog).getByLabelText('Mulai'), { target: { value: geser(0) } });
    fireEvent.change(within(dialog).getByLabelText(/Sampai/), { target: { value: geser(60) } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Alasan' }), { target: { value: 'Sakit' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan delegasi' }));
    expect(await within(dialog).findByText('Delegasi paling lama 60 hari.')).toBeTruthy();
    expect(klien.post).not.toHaveBeenCalled();
  });

  it('menampilkan galat API dalam bahasa Indonesia dan tetap membuka form', async () => {
    pasang();
    (klien.post as Mock).mockRejectedValueOnce(galat('delegasi_tumpang_tindih', 'overlap', 422));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Buat delegasi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Buat delegasi' });
    await waitFor(() => expect((within(dialog).getByRole('combobox', { name: 'Divisi' }) as HTMLSelectElement).disabled).toBe(false));
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Divisi' }), { target: { value: 'bar' } });
    await isiWakil();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Alasan' }), { target: { value: 'Cuti' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan delegasi' }));
    expect(await within(dialog).findByText(/sudah punya delegasi yang tumpang tindih/)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Buat delegasi' })).toBeTruthy();
  });

  it('hanya HR penuh: kepala divisi dialihkan ke Beranda kru', async () => {
    pasang('divisi');
    tampil();
    expect(await screen.findByText('Beranda kru.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Delegasi persetujuan' })).toBeNull();
  });
});
