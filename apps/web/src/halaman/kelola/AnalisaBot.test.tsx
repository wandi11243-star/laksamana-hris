import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BahanAnalisa } from '@laksamana/api';
import { ApiError } from '../../lib/api';
import { AnalisaBot } from './AnalisaBot';
import { bacaJawaban, contohJawaban } from './jawaban-bot';

const m = vi.hoisted(() => ({ get: vi.fn(), halaman: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/auth', () => ({ useAuth: () => ({ keluar: vi.fn() }) }));
vi.mock('../../lib/api', async (asli) => ({ ...(await asli<typeof import('../../lib/api')>()), klien: m }));

const bahan = (id: string): BahanAnalisa => ({
  lamaran_id: id, sidik: 'sidik-cv', teks_cv: `Waiter di kafe, CV ${id}`,
  lowongan: [{ lowongan_id: 'w1', posisi: 'Waiters', tugas: 'Mengantar pesanan', sidik: 'sidik-w1', kriteria: [{ no: 1, teks: 'Lulusan SMA', wajib: true }, { no: 2, teks: 'Pernah melayani tamu', wajib: false }] }],
});
const jawab = (kriteria: object[]) => JSON.stringify({ lowongan: [{ no: 1, kriteria }], ringkasan: 'Setahun di kafe.' });
const LENGKAP = jawab([{ no: 1, status: 'TERPENUHI', kutipan: 'SMA', alasan: 'Lulus SMA.' }, { no: 2, status: 'TERPENUHI', kutipan: 'Waiter di kafe' }]);
const baris = (id: string, cv_terbaca = true) => ({ lamaran_id: id, cv_terbaca });
const hasil = (kelompok: string) => ({
  lamaran_id: 'l2', kandidat_id: 'k2', nama: 'Siti', posisi: null, tahap: 'PRASELEKSI', sumber: 'WA', dibuat: 1, cv_terbaca: true, berubah: 4, terdaftar: [],
  analisa: { cocok: [{ lowongan_id: 'w1', posisi: 'Waiters', buka: true, usang: false, kelompok, skor: 100, kriteria: [{ teks: 'Lulusan SMA', status: 'TERPENUHI', kutipan: 'SMA' }] }], ringkasan: '', kekuatan: [], perlu_digali: [], pertanyaan: [], model: 'x', oleh: 'Bot', waktu: 1, usang: false },
});

function tampil(alamat = '/kelola/rekrutmen/bot') {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[alamat]}><AnalisaBot /></MemoryRouter></QueryClientProvider>);
}
const isi = async (teks: string) => fireEvent.change(await screen.findByLabelText('Jawaban JSON'), { target: { value: teks } });
const tekan = (nama: string) => fireEvent.click(screen.getByRole('button', { name: nama }));

beforeEach(() => {
  vi.resetAllMocks();
  m.get.mockImplementation((p: string) => Promise.resolve(bahan(p.split('/')[3] ?? '')));
});
afterEach(cleanup);

describe('AnalisaBot', () => {
  it('finds the next readable CV on a later page, sends the answer, and files a good fit', async () => {
    m.halaman.mockImplementation((p: string) =>
      Promise.resolve({ data: p.endsWith('halaman=1') ? [baris('l1', false)] : [baris('l2'), baris('l3')], meta: { total: 31, per_halaman: 30 } }));
    m.post.mockResolvedValue(hasil('POTENSIAL'));
    tampil();
    expect(await screen.findByText('Waiter di kafe, CV l2')).toBeInTheDocument();
    expect(screen.getByText('Kriteria 1: Lulusan SMA (syarat wajib)')).toBeInTheDocument();
    await isi('Ini jawabannya:\n```json\n' + LENGKAP + '\n```');
    tekan('Kirim hasil');

    expect(await screen.findByText(/Potensial untuk Waiters dan belum masuk Pipeline/)).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/lamaran/l2/analisa/hasil', {
      sidik: 'sidik-cv', model: null, ringkasan: 'Setahun di kafe.', kekuatan: [], perlu_digali: [], pertanyaan: [],
      lowongan: [{ lowongan_id: 'w1', sidik: 'sidik-w1', kriteria: [
        { no: 1, status: 'TERPENUHI', kutipan: 'SMA', alasan: 'Lulus SMA.' }, { no: 2, status: 'TERPENUHI', kutipan: 'Waiter di kafe', alasan: null }] }],
    });
    tekan('Lihat analisa Siti');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Masukkan ke Waiters' }));
    await waitFor(() => expect(m.post).toHaveBeenLastCalledWith('/hris/lamaran/l2/tahap', { tahap: 'BARU', berubah: 4, lowongan_id: 'w1' }));
  });

  it('keeps the typed answer when the server refuses, and moves on with an empty box', async () => {
    m.halaman.mockResolvedValue({ data: [baris('l2'), baris('l3')], meta: { total: 2, per_halaman: 30 } });
    m.post.mockRejectedValue(new ApiError(409, { code: 'bahan_berubah', message: 'Ambil bahan lagi.' }));
    tampil();
    await isi(LENGKAP);
    tekan('Kirim hasil');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ambil bahan lagi.');
    expect(screen.getByLabelText('Jawaban JSON')).toHaveValue(LENGKAP);
    tekan('Lewati CV ini');
    expect(await screen.findByText('Waiter di kafe, CV l3')).toBeInTheDocument();
    expect(screen.getByLabelText('Jawaban JSON')).toHaveValue('');
    tekan('Lewati CV ini');
    expect(await screen.findByText(/^Selesai\./)).toBeInTheDocument();
  });

  it('reads one chosen application, and shows the refusal to other accounts', async () => {
    tampil('/kelola/rekrutmen/bot?lamaran=l9');
    expect(await screen.findByText('Waiter di kafe, CV l9')).toBeInTheDocument();
    expect(m.halaman).not.toHaveBeenCalled();
    cleanup();
    m.get.mockRejectedValue(new ApiError(403, { code: 'forbidden', message: 'Hanya akun agen.' }));
    tampil('/kelola/rekrutmen/bot?lamaran=l9');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByLabelText('Jawaban JSON')).not.toBeInTheDocument();
  });
});

describe('bacaJawaban', () => {
  it('accepts its own example', () => expect(bacaJawaban(contohJawaban(bahan('l1')), bahan('l1')).lowongan[0]?.kriteria).toHaveLength(2));
  it.each([
    ['bukan json', /bukan JSON/],
    ['{"lowongan":[]}', /Lowongan 1 \(Waiters\) harus dijawab/],
    [jawab([{ no: 1, status: 'TERPENUHI', kutipan: 'SMA' }]), /punya 2 kriteria, yang dijawab 1/],
    [jawab([{ no: 1, status: 'OK' }, { no: 2, status: 'TIDAK_TERLIHAT' }]), /kriteria 1: status harus/],
    [jawab([{ no: 1, status: 'SEBAGIAN' }, { no: 2, status: 'TIDAK_TERLIHAT' }]), /harus disertai kutipan/],
    [jawab([{ no: 1, status: 'TIDAK_TERLIHAT' }, { no: 1, status: 'TIDAK_TERLIHAT' }]), /kriteria 2 belum dijawab/],
  ])('says what to fix in %s', (teks, harap) => expect(() => bacaJawaban(teks, bahan('l1'))).toThrow(harap));
});
