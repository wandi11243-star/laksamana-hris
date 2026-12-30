import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalisaCv, BarisAnalisaCv, CocokLowongan, MetaAnalisaCv } from '@laksamana/api';
import { ApiError } from '../../lib/api';
import { HalamanAnalisaCv } from './HalamanAnalisaCv';

const m = vi.hoisted(() => ({ useQueryAman: vi.fn(), post: vi.fn(), postAi: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: m.useQueryAman }));
vi.mock('../../lib/api', async (asli) => ({
  ...(await asli<typeof import('../../lib/api')>()),
  klien: { halaman: vi.fn(), post: m.post },
  klienAi: { post: m.postAi },
}));

const cocok = (lowongan_id: string, posisi: string, skor: number, lebih: Partial<CocokLowongan> = {}): CocokLowongan => ({
  lowongan_id, posisi, skor, buka: true, usang: false, kelompok: skor >= 70 ? 'POTENSIAL' : 'PERLU_DICEK',
  kriteria: [{ teks: `Syarat ${posisi}`, status: skor ? 'TERPENUHI' : 'TIDAK_TERLIHAT', kutipan: skor ? 'dua tahun di kedai' : null }], ...lebih,
});
const analisa = (...c: CocokLowongan[]): AnalisaCv => ({
  cocok: c, ringkasan: 'Dua tahun di kedai kopi.', kekuatan: ['Terbiasa jam ramai'], perlu_digali: [], pertanyaan: [],
  model: 'uji', oleh: 'Dina', waktu: Date.parse('2026-12-29T10:00:00+07:00'), usang: false,
});
const baris = (n: string, lebih: Partial<BarisAnalisaCv> = {}): BarisAnalisaCv => ({
  lamaran_id: `l-${n}`, kandidat_id: `k-${n}`, nama: n, posisi: 'Barista', tahap: 'BARU', sumber: 'WA', dibuat: 1, cv_terbaca: true,
  terdaftar: [{ lowongan_id: 'w1', lamaran_id: `l-${n}`, tahap: 'BARU' }], analisa: null, ...lebih,
});
const META: MetaAnalisaCv = {
  halaman: 1, per_halaman: 30, total: 3, maks_lowongan: 8, gugur: 0, ai: { aktif: true, terpakai: 24, batas: 300 },
  lowongan: [
    { id: 'w1', posisi: 'Barista', divisi: 'bar', kriteria: 3 },
    { id: 'w2', posisi: 'Kasir', divisi: 'foh', kriteria: 2 },
    { id: 'w3', posisi: 'Cook', divisi: 'dapur', kriteria: 0 },
  ],
};

function tampil(data: BarisAnalisaCv[], alamat = '/kelola/rekrutmen/analisa-cv', meta: Partial<MetaAnalisaCv> = {}, hasil = data) {
  m.useQueryAman.mockImplementation(([, sumber]: string[]) => ({
    data: { data: sumber === 'SUDAH' ? hasil : data, meta: { ...META, ...meta } }, isPending: false, isError: false, refetch: vi.fn(),
  }));
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[alamat]}>
        <HalamanAnalisaCv />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const centang = (nama: RegExp | string) => fireEvent.click(screen.getByRole('checkbox', { name: nama }));
const setuju = () => centang(/Semua kandidat yang dipilih setuju/);

beforeEach(() => {
  m.post.mockReset();
  m.postAi.mockReset();
});
afterEach(cleanup);

describe('HalamanAnalisaCv', () => {
  it('compares the ticked CVs with every open vacancy that has criteria, after consent and the button', async () => {
    const dibaca = (nama: string) => baris(nama, { analisa: analisa(cocok('w2', 'Kasir', 82), cocok('w1', 'Barista', 71)) });
    m.postAi.mockImplementation((alamat: string) =>
      Promise.resolve(dibaca(alamat.includes('Siti') ? 'Siti' : 'Budi')),
    );
    tampil([baris('Siti'), baris('Budi'), baris('Foto', { cv_terbaca: false })], undefined, {}, [dibaca('Siti'), dibaca('Budi')]);
    expect(screen.getByText('Kuota bulan ini: 24/300 terpakai')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Cook/ })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Foto/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Analisa CV' })).toBeDisabled();

    centang('Pilih semua di halaman ini');
    const tombol = screen.getByRole('button', { name: 'Analisa 2 CV' });
    expect(tombol).toBeDisabled();
    setuju();
    expect(m.postAi).not.toHaveBeenCalled();
    fireEvent.click(tombol);

    expect(await screen.findByText('2 CV selesai dianalisa. Hasilnya ada di bawah nama masing-masing.')).toBeInTheDocument();
    // HR stays on the applicant list.
    expect(screen.getByRole('region', { name: 'Daftar CV' })).toBeInTheDocument();
    expect(m.postAi.mock.calls).toEqual([
      ['/hris/lamaran/l-Siti/analisa', { lowongan_ids: ['w1', 'w2'], kandidat_setuju: true }],
      ['/hris/lamaran/l-Budi/analisa', { lowongan_ids: ['w1', 'w2'], kandidat_setuju: true }],
    ]);
  });

  it('says a kept CV has no vacancy yet', () => {
    tampil([baris('Siti', { tahap: 'PRASELEKSI', posisi: null, terdaftar: [{ lowongan_id: null, lamaran_id: 'l-Siti', tahap: 'PRASELEKSI' }] })]);
    expect(screen.getByText('Belum ada lowongan · WhatsApp')).toBeInTheDocument();
  });

  it('applies the vacancy selection from one dialog and asks for consent again when adding a CV', async () => {
    m.postAi.mockResolvedValue(baris('Siti', { analisa: analisa(cocok('w1', 'Barista', 91)) }));
    tampil([baris('Siti'), baris('Budi')]);
    fireEvent.click(screen.getByRole('button', { name: 'Ubah pilihan lowongan' }));
    const dialog = screen.getByRole('dialog', { name: 'Pilih lowongan' });
    expect(within(dialog).getByRole('checkbox', { name: /Cook/ })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Kasir' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Terapkan' }));
    expect(screen.getByText('Barista', { selector: 'p' })).toBeInTheDocument();

    centang(/Siti/);
    setuju();
    centang(/Budi/);
    expect(screen.getByRole('button', { name: 'Analisa 2 CV' })).toBeDisabled();
    centang(/Budi/);
    setuju();
    fireEvent.click(screen.getByRole('button', { name: 'Analisa 1 CV' }));
    expect(m.postAi).toHaveBeenCalledExactlyOnceWith('/hris/lamaran/l-Siti/analisa', { lowongan_ids: ['w1'], kandidat_setuju: true });
    expect(await screen.findByText(/1 CV selesai dianalisa/)).toBeInTheDocument();
  });

  it('reads one CV at a time and stops after the current one when asked', async () => {
    let jawab: (b: BarisAnalisaCv) => void = () => {};
    m.postAi.mockImplementation(() => new Promise((r) => (jawab = r)));
    tampil([baris('Siti'), baris('Budi')]);
    centang('Pilih semua di halaman ini');
    setuju();
    fireEvent.click(screen.getByRole('button', { name: 'Analisa 2 CV' }));
    expect(await screen.findByText('Sedang menganalisa Siti…')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Berhenti' }));
    await act(async () => jawab(baris('Siti', { analisa: analisa(cocok('w1', 'Barista', 90)) })));
    expect(await screen.findByText(/^1 CV selesai dianalisa/)).toBeInTheDocument();
    expect(m.postAi).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Analisa 1 CV' })).toBeDisabled();
  });

  it('goes on after one bad CV, and stops when nothing later can succeed', async () => {
    m.postAi
      .mockRejectedValueOnce(new ApiError(422, { code: 'cv_tanpa_teks', message: 'CV ini foto.' }))
      .mockRejectedValueOnce(new ApiError(429, { code: 'ai_batas_bulan', message: 'Batas 300 analisa habis.' }));
    tampil([baris('Siti'), baris('Budi'), baris('Cici')]);
    centang('Pilih semua di halaman ini');
    setuju();
    fireEvent.click(screen.getByRole('button', { name: 'Analisa 3 CV' }));
    expect(await screen.findByText('Batas 300 analisa habis.')).toBeInTheDocument();
    expect(screen.getByText('Siti: CV ini foto.')).toBeInTheDocument();
    expect(m.postAi).toHaveBeenCalledTimes(2);
  });

  const gugur = (lebih: Partial<CocokLowongan> = {}) =>
    cocok('w1', 'Barista', 60, { kelompok: 'TIDAK_SYARAT', kriteria: [{ teks: 'Lulusan IT', status: 'BERTENTANGAN', kutipan: 'S1 Akuntansi', wajib: true }], ...lebih });

  it('can switch from results to failed must-haves, and does not recommend the failed vacancy', async () => {
    const hasil = baris('Siti', { analisa: analisa(gugur()) });
    m.postAi.mockResolvedValue(hasil);
    tampil([hasil], undefined, { gugur: 2 });
    centang(/Siti/);
    setuju();
    fireEvent.click(screen.getByRole('button', { name: 'Analisa 1 CV' }));
    expect(await screen.findByText('Belum ada lowongan yang cocok')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tidak memenuhi syarat (2)' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tampilkan'), { target: { value: 'GUGUR' } });
    expect(screen.getByText('Syarat: Lulusan IT. Di CV: “S1 Akuntansi”')).toBeInTheDocument();
    expect(m.post).not.toHaveBeenCalled();
  });

  it('archives only the ticked ones, with the reason in view and never on an outdated reading', async () => {
    m.post.mockResolvedValueOnce({ diarsipkan: ['l-Siti'], dilewati: 0 });
    tampil(
      [
        baris('Siti', { analisa: analisa(cocok('w2', 'Kasir', 80), gugur()) }),
        baris('Budi', { analisa: analisa(gugur({ skor: 20 })) }),
        baris('Cici', { analisa: analisa(gugur({ usang: true })) }),
      ],
      '/kelola/rekrutmen/analisa-cv?tampil=gugur',
    );
    expect(screen.getAllByText('Syarat: Lulusan IT. Di CV: “S1 Akuntansi”')).toHaveLength(3);
    expect(screen.getAllByText(/Kriteria lainnya banyak yang cocok/)).toHaveLength(2);
    expect(screen.getByText('Cocok untuk Kasir (80)')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Cici/ })).toBeDisabled();
    expect(screen.queryByRole('region', { name: 'Jalankan analisa' })).not.toBeInTheDocument();
    // Siti fits the rest well, so only Budi is ticked at first.
    expect(screen.getByRole('button', { name: 'Pindahkan 1 pelamar ke arsip' })).toBeEnabled();
    centang(/Budi/);
    expect(screen.getByRole('button', { name: 'Pilih pelamar dulu' })).toBeDisabled();
    centang(/Siti/);
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan 1 pelamar ke arsip' }));
    expect(await screen.findByText(/1 pelamar dipindah ke arsip/)).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/rekrutmen/analisa-cv/arsip', { lamaran_ids: ['l-Siti'] });
  });

  it('warns about website applicants, and stays shut without a key', () => {
    tampil([baris('Siti', { sumber: 'WEBSITE' })], undefined, { ai: { aktif: false, terpakai: 0, batas: 300 } });
    centang(/Siti/);
    expect(screen.getByText(/1 dari yang dipilih melamar lewat website/)).toBeInTheDocument();
    setuju();
    expect(screen.getByRole('button', { name: 'Analisa 1 CV' })).toBeDisabled();
    expect(screen.getByText(/AI belum diaktifkan di server/)).toBeInTheDocument();
  });

  it('shows the reasons and files a saved person into the better vacancy', async () => {
    m.post.mockResolvedValueOnce({ id: 'l-baru' });
    tampil(
      [
        baris('Siti', { analisa: analisa(cocok('w2', 'Kasir', 82), cocok('w1', 'Barista', 60)) }),
        baris('Budi', { analisa: analisa(cocok('w1', 'Barista', 10)) }),
        baris('Cici', { analisa: analisa(cocok('w1', 'Barista', 95, { buka: false })) }),
      ],
      '/kelola/rekrutmen/analisa-cv?tampil=sudah',
    );
    expect(screen.getByText('Belum ada lowongan yang cocok')).toBeInTheDocument();
    expect(screen.getByText('Lowongan yang dibandingkan sudah tidak dibuka')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat analisa Siti' }));
    const lembar = await screen.findByRole('dialog');
    expect(within(lembar).getAllByText('Di CV: “dua tahun di kedai”')).toHaveLength(2);
    expect(within(lembar).getByRole('link', { name: 'Sudah di Barista', hidden: true })).toHaveAttribute('href', '/kelola/rekrutmen/lamaran/l-Siti');
    fireEvent.click(within(lembar).getByRole('button', { name: 'Masukkan ke Kasir' }));
    expect(await screen.findByText(/Masuk ke Pipeline Kasir, tahap Baru\. Lamaran sebelumnya tetap ada\./)).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/lowongan/w2/lamaran', { kandidat_id: 'k-Siti', sumber: 'ARSIP' });
  });

  it('shows which CV is being read, then the result under that name on the same list', async () => {
    let selesai!: (v: BarisAnalisaCv) => void;
    m.postAi.mockReturnValue(new Promise<BarisAnalisaCv>((r) => (selesai = r)));
    tampil([baris('Siti', { analisa: analisa(cocok('w2', 'Kasir', 82)) })]);
    expect(screen.getByText('Paling cocok: Kasir')).toBeInTheDocument();
    centang(/Siti/);
    setuju();
    fireEvent.click(screen.getByRole('button', { name: 'Analisa 1 CV' }));
    expect(screen.getByText('Sedang menganalisa Siti…')).toBeInTheDocument();
    expect(screen.getByText('Sedang dianalisa…')).toBeInTheDocument();
    await act(async () => selesai(baris('Siti')));
    expect(screen.queryByText('Sedang menganalisa Siti…')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lihat analisa Siti' })).toBeInTheDocument();
  });

  it('offers upload and manual entry behind one add button', () => {
    tampil([]);
    fireEvent.click(screen.getByRole('button', { name: 'Tambah calon' }));
    const dialog = screen.getByRole('dialog', { name: 'Tambah calon' });
    expect(within(dialog).getByRole('button', { name: 'Unggah CV' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Isi manual' })).toBeInTheDocument();
  });

  it('moves a waiting applicant into the pipeline of the vacancy HR picks', async () => {
    m.post.mockResolvedValue({});
    const calon = baris('Siti', {
      tahap: 'PRASELEKSI', berubah: 4, terdaftar: [{ lowongan_id: 'w1', lamaran_id: 'l-Siti', tahap: 'PRASELEKSI' }],
      analisa: analisa(cocok('w2', 'Kasir', 82)),
    });
    tampil([calon], '/kelola/rekrutmen/arsip?tampil=sudah');
    fireEvent.click(screen.getByRole('button', { name: 'Lihat analisa Siti' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Masukkan ke Kasir' }));
    await waitFor(() => expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/lamaran/l-Siti/tahap', { tahap: 'BARU', berubah: 4, lowongan_id: 'w2' }));
  });
});
