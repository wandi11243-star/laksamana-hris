import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalisaCv, BarisAnalisaCv, CocokLowongan, MetaAnalisaCv, SaringCepat } from '@laksamana/api';
import { HalamanAnalisaCv } from './HalamanAnalisaCv';

const m = vi.hoisted(() => ({ useQueryAman: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: m.useQueryAman }));
vi.mock('../../lib/api', async (asli) => ({
  ...(await asli<typeof import('../../lib/api')>()),
  klien: { halaman: vi.fn(), post: m.post },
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
const rincian = (nama: string) => fireEvent.click(screen.getByRole('button', { name: `Rincian ${nama}` }));
const centang = (nama: RegExp | string) => fireEvent.click(screen.getByRole('checkbox', { name: nama }));

beforeEach(() => {
  m.post.mockReset();
});
afterEach(cleanup);

describe('HalamanAnalisaCv', () => {
  it('lists applicants with the reading the agent sent, and has no analyse button', () => {
    tampil([baris('Siti', { analisa: analisa(cocok('w2', 'Kasir', 82)) }), baris('Budi'), baris('Foto', { cv_terbaca: false })]);
    expect(screen.getAllByText('Belum dianalisa')).toHaveLength(2);
    expect(screen.queryByText('Paling cocok: Kasir')).not.toBeInTheDocument();
    rincian('Siti');
    expect(screen.getByText('Paling cocok: Kasir')).toBeInTheDocument();
    rincian('Foto');
    expect(screen.getByText(/Teks CV belum bisa dibaca/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Analisa/ })).not.toBeInTheDocument();
    // Cook has no criteria, so no CV can be compared with it.
    expect(screen.getByText(/dilewati saat analisa: Cook\./)).toBeInTheDocument();
  });

  const saring = (skor: number, lebih: Partial<SaringCepat> = {}): SaringCepat => ({
    lowongan_id: 'w1', posisi: 'Barista', skor, maks: 23, cukup: true, syarat: [],
    rincian: [{ bagian: 'Pengalaman sesuai posisi', nilai: 9, maks: 9, alasan: '"barista" ada di jawaban formulir.' }], ...lebih,
  });

  it('shows the quick score with its reasons, and labels without hiding anyone', () => {
    tampil([
      baris('Siti', {
        saring: saring(12, { syarat: [{ syarat: 'Berdomisili di Pekanbaru', status: 'TIDAK', alasan: 'Domisili tertulis: Medan.' }] }),
        tanda: [{ kode: 'HP_DOBEL', alasan: 'Nomor HP juga dipakai: Contoh.' }],
      }),
      baris('Budi', { saring: saring(6, { cukup: false }) }),
    ]);
    expect(screen.getByRole('checkbox', { name: 'Pilih Siti' }).closest('li')).toHaveTextContent(/52%.*Gagal syarat.*1 perlu dicek/);
    rincian('Siti');
    rincian('Budi');
    expect(screen.getByText('Tidak memenuhi syarat')).toBeInTheDocument();
    expect(screen.getByText(/Nomor HP juga dipakai: Contoh\./)).toBeInTheDocument();
    expect(screen.getAllByText('"barista" ada di jawaban formulir.')).toHaveLength(2);
    expect(screen.getByText('12 dari 23 = 52%')).toBeInTheDocument();
    // Too little data: no percentage at all, not a low one.
    expect(screen.getByText('6 dari 23')).toBeInTheDocument();
  });

  it('filters and orders the applicant list from the address', () => {
    const kunci = (...k: string[]) => {
      const terakhir = m.useQueryAman.mock.calls.map(([q]) => q as string[]).filter((q) => q[0] === 'analisa-cv').at(-1);
      expect(terakhir).toEqual(['analisa-cv', 'CALON', ...k, '', '1']);
    };
    tampil([baris('Siti')], '/kelola/rekrutmen/arsip?lowongan=w2');
    kunci('w2', 'NILAI');
    fireEvent.change(screen.getByLabelText('Urutkan'), { target: { value: 'TERBARU' } });
    kunci('w2', 'TERBARU');
    fireEvent.change(screen.getByLabelText('Lowongan'), { target: { value: '' } });
    kunci('', 'TERBARU');
  });

  it('files the ticked applicants in one press and names the ones that stayed', async () => {
    m.post.mockResolvedValueOnce({ dipindah: ['l-Siti'], gagal: [{ lamaran_id: 'l-Budi', nama: 'Budi', alasan: 'Data ini baru saja diubah.' }] });
    tampil([baris('Siti', { berubah: 2 }), baris('Budi', { berubah: 3, posisi: null }), baris('Cici', { berubah: 4 })]);
    centang('Pilih Siti');
    centang('Pilih Budi');
    expect(screen.getByText(/1 calon belum punya lowongan/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Pindahkan ke'), { target: { value: 'w2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Masukkan ke Pipeline' }));
    expect(await screen.findByText('1 calon masuk ke Pipeline, tahap Baru.')).toBeInTheDocument();
    expect(screen.getByText('Budi: Data ini baru saja diubah.')).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/rekrutmen/calon/pipeline', {
      calon: [{ lamaran_id: 'l-Siti', berubah: 2 }, { lamaran_id: 'l-Budi', berubah: 3 }], lowongan_id: 'w2',
    });
    expect(screen.getByRole('button', { name: 'Masukkan ke Pipeline' })).toBeDisabled();
  });

  it('treats a CV folder as no vacancy: not a destination, not missing criteria, and HR must pick one', () => {
    const wadah = { id: 'w9', posisi: 'El Oasis - Kumpulan CV', divisi: null, kriteria: 0, kumpulan: true };
    tampil([baris('Siti', { posisi: wadah.posisi, kumpulan: true, saring: saring(17, { kena_posisi: true }) })], undefined, { lowongan: [...META.lowongan, wadah] });
    expect(screen.getByText('Pengalaman sesuai: Barista')).toBeInTheDocument();
    expect(screen.getByText(/dilewati saat analisa: Cook\./)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Lowongan')).getByRole('option', { name: wadah.posisi })).toBeInTheDocument();
    const tujuan = screen.getByLabelText('Pindahkan ke');
    expect(within(tujuan).queryByRole('option', { name: wadah.posisi })).not.toBeInTheDocument();
    expect(tujuan).toBeDisabled();
    centang('Pilih Siti');
    expect(screen.getByRole('button', { name: 'Masukkan ke Pipeline' })).toBeDisabled();
    fireEvent.change(tujuan, { target: { value: 'w1' } });
    expect(screen.getByRole('button', { name: 'Masukkan ke Pipeline' })).toBeEnabled();
  });

  const JUMLAH = { COCOK: 4, POTENSIAL: 1, BELUM_PASTI: 2, BELUM_COCOK: 3 };

  it('has a tab per group with its count, and asks the server for one group', () => {
    tampil([baris('Siti', { kelompok: 'COCOK' }), baris('Budi', { kelompok: 'POTENSIAL', posisi: null })], undefined, { kelompok: JUMLAH });
    const tab = within(screen.getByRole('group', { name: 'Kelompok calon' }));
    expect(tab.getAllByRole('button').map((t) => t.textContent)).toEqual(['Semua10', 'Cocok4', 'Potensial1', 'Belum pasti2', 'Belum cocok3', 'Arsip']);
    fireEvent.click(tab.getByRole('button', { name: /^Potensial/ }));
    expect(tab.getByRole('button', { name: /^Potensial/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Pengalamannya relevan, tapi belum ada lowongan yang pas.')).toBeInTheDocument();
    expect(m.useQueryAman).toHaveBeenCalledWith(['analisa-cv', 'CALON', '', 'NILAI', 'POTENSIAL', '1'], expect.anything(), expect.anything());
  });

  it('archives from the tab of those who do not fit, only the ticked ones and only when pressed', async () => {
    m.post.mockResolvedValueOnce({ dipindah: ['l-Siti'], gagal: [] });
    tampil([baris('Siti', { kelompok: 'BELUM_COCOK', berubah: 2 }), baris('Budi', { kelompok: 'BELUM_COCOK', berubah: 3 })], '/kelola/rekrutmen/arsip?kelompok=belum_cocok', { kelompok: JUMLAH });
    expect(screen.queryByRole('button', { name: 'Masukkan ke Pipeline' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pindahkan ke arsip' })).toBeDisabled();
    expect(m.post).not.toHaveBeenCalled();
    centang('Pilih Siti');
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan ke arsip' }));
    expect(await screen.findByText('1 calon dipindahkan ke arsip.')).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/rekrutmen/calon/arsip', { calon: [{ lamaran_id: 'l-Siti', berubah: 2 }] });
  });

  it('says a kept CV has no vacancy yet', () => {
    tampil([baris('Siti', { tahap: 'PRASELEKSI', posisi: null, terdaftar: [{ lowongan_id: null, lamaran_id: 'l-Siti', tahap: 'PRASELEKSI' }] })]);
    expect(screen.getByText('Belum ada lowongan · WhatsApp')).toBeInTheDocument();
  });

  const gugur = (lebih: Partial<CocokLowongan> = {}) =>
    cocok('w1', 'Barista', 60, { kelompok: 'TIDAK_SYARAT', kriteria: [{ teks: 'Lulusan IT', status: 'BERTENTANGAN', kutipan: 'S1 Akuntansi', wajib: true }], ...lebih });

  it('leads from Belum cocok to everyone failing a must-have, and does not recommend the failed vacancy', () => {
    const hasil = baris('Siti', { analisa: analisa(gugur()) });
    tampil([hasil], '/kelola/rekrutmen/arsip?kelompok=belum_cocok', { gugur: 2 });
    rincian('Siti');
    expect(screen.getByText('Belum ada lowongan yang cocok')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Lihat 2 pelamar yang gagal syarat wajib/ }));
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
    // Siti fits the rest well, so only Budi is ticked at first.
    expect(screen.getByRole('button', { name: 'Pindahkan 1 pelamar ke arsip' })).toBeEnabled();
    centang(/Budi/);
    expect(screen.getByRole('button', { name: 'Pilih pelamar dulu' })).toBeDisabled();
    centang(/Siti/);
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan 1 pelamar ke arsip' }));
    expect(await screen.findByText(/1 pelamar dipindah ke arsip/)).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/rekrutmen/analisa-cv/arsip', { lamaran_ids: ['l-Siti'] });
  });

  it('shows the reasons and files a saved person into the better vacancy', async () => {
    m.post.mockResolvedValueOnce({ id: 'l-baru' });
    tampil(
      [
        baris('Siti', { analisa: analisa(cocok('w2', 'Kasir', 82), cocok('w1', 'Barista', 60)) }),
        baris('Budi', { analisa: analisa(cocok('w1', 'Barista', 10)) }),
        baris('Cici', { analisa: analisa(cocok('w1', 'Barista', 95, { buka: false })) }),
      ],
    );
    for (const n of ['Siti', 'Budi', 'Cici']) rincian(n);
    expect(screen.getByText('Belum ada lowongan yang cocok')).toBeInTheDocument();
    expect(screen.getByText('Lowongan yang dibandingkan sudah tidak dibuka')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat analisa Siti' }));
    const lembar = await screen.findByRole('dialog');
    expect(within(lembar).getAllByText('Di CV: “dua tahun di kedai”')).toHaveLength(2);
    expect(within(lembar).getByRole('link', { name: 'Sudah di Barista', hidden: true })).toHaveAttribute('href', '/kelola/rekrutmen/lamaran/l-Siti');
    fireEvent.click(within(lembar).getByRole('button', { name: 'Masukkan ke Kasir' }));
    expect((await screen.findAllByText(/Masuk ke Pipeline Kasir, tahap Baru\. Lamaran sebelumnya tetap ada\./)).length).toBeGreaterThan(0);
    expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/lowongan/w2/lamaran', { kandidat_id: 'k-Siti', sumber: 'ARSIP' });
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
    tampil([calon]);
    rincian('Siti');
    fireEvent.click(screen.getByRole('button', { name: 'Lihat analisa Siti' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Masukkan ke Kasir' }));
    await waitFor(() => expect(m.post).toHaveBeenCalledExactlyOnceWith('/hris/lamaran/l-Siti/tahap', { tahap: 'BARU', berubah: 4, lowongan_id: 'w2' }));
  });
});
