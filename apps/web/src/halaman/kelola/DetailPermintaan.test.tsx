import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PermintaanTenaga } from '@laksamana/api';
import { PengajuanTim } from './PengajuanTim';

const mocks = vi.hoisted(() => ({
  useQueryAman: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/today', () => ({ useToday: () => ({ data: { bolehSetujuRekrutmen: false } }) }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {
    code = 'x';
  },
  klien: { get: vi.fn(), post: mocks.post, patch: mocks.patch },
  pesanError: (_c: string, m: string) => m,
}));

const dasar: PermintaanTenaga = {
  id: 'pm-1',
  divisi: '1',
  divisi_nama: 'Bar',
  lowongan_status: 'BUKA',
  posisi: 'Barista',
  jumlah: 1,
  jenis: 'TAMBAHAN',
  jenis_kerja: 'KARYAWAN',
  alasan: '',
  dibutuhkan_tgl: null,
  kualifikasi: '',
  status: 'DISETUJUI',
  pemohon_id: 'u1',
  jumlah_final: 1,
  alasan_ubah: '',
  berubah: 4,
  ditunda: false,
  ditunda_sejak: null,
  ditunda_alasan: '',
  jeda_hari: 0,
  pemenuhan: { label: 'SEDANG_DICARI', terisi: 0, jumlah: 1, mulai_kerja: null },
  lama: {
    menunggu_persetujuan: 1,
    proses_hr: 5,
    menunggu_mulai: 0,
    total: 6,
    target: 21,
    lewat: false,
    sisa: 16,
    selesai: false,
  },
};

function tampil(rows: PermintaanTenaga[], alamat = '/') {
  mocks.useQueryAman.mockImplementation((key: string[]) => {
    const isi =
      key[0] === 'kelola-permintaan' ? rows : key[0] === 'kelola-lowongan-semua' || key[0] === 'permintaan-divisi' ? [] : {};
    return { data: isi, isPending: false, isError: false, refetch: mocks.refetch };
  });
  render(
    <MemoryRouter initialEntries={[alamat]}>
      <PengajuanTim />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.post.mockReset();
  mocks.patch.mockReset();
  mocks.refetch.mockReset();
});
afterEach(cleanup);

async function bukaLembar() {
  fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat Barista' }))[0]!);
}

describe('Permintaan di Pengajuan Tim: tunda dan lanjut', () => {
  it('shows the HR clock on an approved request', () => {
    tampil([dasar]);
    expect(screen.getAllByText('Hari ke-5 dari 21').length).toBeGreaterThan(0);
  });

  it('requires a reason before pausing', async () => {
    tampil([dasar]);
    await bukaLembar();
    fireEvent.click(screen.getByRole('button', { name: 'Tunda proses' }));
    expect(await screen.findByText('Tulis alasan menunda agar tercatat.')).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('pauses with the reason and the current version, then shows the server row', async () => {
    mocks.post.mockResolvedValue({
      ...dasar,
      berubah: 5,
      ditunda: true,
      ditunda_sejak: 1,
      ditunda_alasan: 'Anggaran belum turun',
    });
    tampil([dasar]);
    await bukaLembar();
    fireEvent.change(screen.getByLabelText('Alasan menunda'), {
      target: { value: 'Anggaran belum turun' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tunda proses' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/permintaan/pm-1/tunda', {
        berubah: 4,
        alasan: 'Anggaran belum turun',
      }),
    );
    expect(await screen.findByRole('button', { name: 'Lanjutkan proses' })).toBeInTheDocument();
  });

  it('offers resume on a paused request', async () => {
    mocks.post.mockResolvedValue({ ...dasar, berubah: 6 });
    tampil([{ ...dasar, ditunda: true, ditunda_alasan: 'Anggaran belum turun' }]);
    await bukaLembar();
    fireEvent.click(screen.getByRole('button', { name: 'Lanjutkan proses' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/permintaan/pm-1/lanjut', { berubah: 4 }),
    );
  });

  it('hides pause for a request that is already filled', async () => {
    tampil([{ ...dasar, pemenuhan: { label: 'TERPENUHI', terisi: 1, jumlah: 1, mulai_kerja: null } }]);
    await bukaLembar();
    expect(screen.queryByRole('button', { name: 'Tunda proses' })).not.toBeInTheDocument();
  });
});

describe('Permintaan di Pengajuan Tim: level dan mendesak', () => {
  it('shows the urgent badge and the level on the row', () => {
    tampil([{ ...dasar, level: 'LEAD', mendesak: true }]);
    expect(screen.getAllByText('Mendesak').length).toBeGreaterThan(0);
    expect(screen.getByText('Bar · Karyawan · Lead')).toBeInTheDocument();
  });

  it('filters the cards by status group and by unit', () => {
    tampil([
      dasar,
      { ...dasar, id: 'pm-2', posisi: 'Cook', divisi_nama: 'Kitchen', status: 'MENUNGGU_HR', lowongan_status: null },
      { ...dasar, id: 'pm-3', posisi: 'Kasir', status: 'DITOLAK' },
    ]);
    expect(screen.getByRole('button', { name: /^Belum selesai 2/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Kasir')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Ditolak/ }));
    expect(screen.getByText('Kasir')).toBeInTheDocument();
    expect(screen.queryByText('Cook')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Belum selesai/ }));
    fireEvent.change(screen.getByLabelText('Pilih unit'), { target: { value: 'Kitchen' } });
    expect(screen.getByText('Cook')).toBeInTheDocument();
    expect(screen.queryByText('Barista')).not.toBeInTheDocument();
  });

  it('keeps Simpan level off until something changes, then saves with the version', async () => {
    mocks.patch.mockResolvedValue({ ...dasar, berubah: 5, level: 'MANAGER', mendesak: true });
    tampil([dasar]);
    await bukaLembar();
    const simpan = screen.getByRole('button', { name: 'Simpan level' });
    expect(simpan).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Level jabatan'), { target: { value: 'MANAGER' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mendesak' }));
    fireEvent.click(simpan);
    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith('/hris/permintaan/pm-1', {
        level: 'MANAGER',
        mendesak: true,
        berubah: 4,
      }),
    );
    expect(await screen.findByText('Level dan penanda mendesak tersimpan.')).toBeInTheDocument();
  });

  it('does not offer level for a rejected request', async () => {
    tampil([{ ...dasar, status: 'DITOLAK' }]);
    fireEvent.click(screen.getByRole('button', { name: /^Ditolak/ }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Lihat Barista' }))[0]!);
    expect(screen.queryByRole('button', { name: 'Simpan level' })).not.toBeInTheDocument();
  });
});

describe('Permintaan di Pengajuan Tim: panel detail', () => {
  const menunggu: PermintaanTenaga = { ...dasar, status: 'MENUNGGU_HR', lowongan_status: null };

  it('opens from the card title and from a ?buka= link', async () => {
    tampil([dasar]);
    fireEvent.click(screen.getByRole('button', { name: 'Barista' }));
    expect(await screen.findByRole('dialog', { name: 'Barista' })).toBeInTheDocument();
    cleanup();
    tampil([dasar], '/?buka=pm-1');
    expect(await screen.findByRole('dialog', { name: 'Barista' })).toBeInTheDocument();
  });

  it('asks for a note before rejecting', async () => {
    mocks.post.mockResolvedValue({});
    tampil([menunggu], '/?buka=pm-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tolak pengajuan' }));
    expect(await screen.findByText('Tulis catatan agar pemohon tahu tindak lanjutnya.')).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Catatan untuk pemohon'), { target: { value: 'Tim sudah cukup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tolak pengajuan' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/permintaan/pm-1/decision', { status: 'DITOLAK', nota: 'Tim sudah cukup', berubah: 4 }),
    );
  });

  it('approves with the final headcount', async () => {
    mocks.post.mockResolvedValue({});
    tampil([menunggu], '/?buka=pm-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui' }));
    fireEvent.click(screen.getByRole('button', { name: 'Setujui dan buat draf' }));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/permintaan/pm-1/decision', {
        status: 'DISETUJUI', nota: '', berubah: 4, jumlah_final: 1, alasan_ubah: '', biaya_per_orang: null,
      }),
    );
  });
});
