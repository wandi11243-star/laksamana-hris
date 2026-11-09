import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PengaturanRekrutmen } from './PengaturanRekrutmen';
import { EditorDaftarButir } from './EditorDaftarButir';

const mocks = vi.hoisted(() => ({ put: vi.fn(), refetch: vi.fn() }));
vi.mock('../../../lib/api', () => ({
  ApiError: class extends Error {},
  klien: { put: mocks.put, get: vi.fn() },
  pesanError: (_code: string, message: string) => message,
}));
vi.mock('../../../lib/query-aman', () => ({
  useQueryAman: (key: string[]) => key[0] === 'hris-settings'
    ? {
      data: {
        rekrutmenPenyetuju: [],
        rekrutmenRetensiBulan: 12,
        rekrutmenAlasanTolak: [],
        rekrutmenTag: [],
        rekrutmenSuratPenawaran: {
          perusahaan: 'Laksamana Muda',
          alamat: '',
          kota: '',
          kode_surat: '',
          lampiran: '',
          perihal: '',
          pembuka: '',
          ketentuan: [{ teks: 'Ketentuan awal', sub: [] }],
          judul_sop: '',
          sop: [],
          training_bulan: 3,
          kontrak_bulan: 12,
          waktu_kerja: '',
          waktu_libur: '',
          waktu_libur_kontrak: '',
          komponen_training: ['Gaji Pokok'],
          komponen_kontrak: [{ nama: 'Gaji Pokok', teks: '' }],
        },
      },
      isPending: false,
      isError: false,
      refetch: mocks.refetch,
    }
    : { data: { pengguna: [] }, isPending: false, isError: false },
}));
vi.mock('../../../lib/today', () => ({
  useToday: () => ({ data: { bolehKelola: true }, isSuccess: true }),
}));

describe('EditorDaftarButir', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('menambah butir dan sub-butir serta mengirim nilai terstruktur', () => {
    const ubah = vi.fn();
    const { rerender } = render(<EditorDaftarButir label="Ketentuan" nilai={[]} ubah={ubah} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Butir' }));
    const setelahButir = [{ teks: '', sub: [] }];
    expect(ubah).toHaveBeenLastCalledWith(setelahButir);
    rerender(<EditorDaftarButir label="Ketentuan" nilai={setelahButir} ubah={ubah} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Sub-butir' }));
    expect(ubah).toHaveBeenLastCalledWith([{ teks: '', sub: [''] }]);
  });

  it('menukar urutan butir dan menghapus butir', () => {
    const nilai = [{ teks: 'Pertama', sub: [] }, { teks: 'Kedua', sub: [] }];
    const ubah = vi.fn();
    const { rerender } = render(<EditorDaftarButir label="Ketentuan" nilai={nilai} ubah={ubah} />);
    fireEvent.click(screen.getByRole('button', { name: 'Turunkan Ketentuan butir 1' }));
    const urutanBaru = [nilai[1]!, nilai[0]!];
    expect(ubah).toHaveBeenLastCalledWith(urutanBaru);
    rerender(<EditorDaftarButir label="Ketentuan" nilai={urutanBaru} ubah={ubah} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Hapus butir' })[0]!);
    expect(ubah).toHaveBeenLastCalledWith([nilai[0]]);
  });
});

describe('kartu Surat penawaran', () => {
  it('menyimpan payload rekrutmenSuratPenawaran melalui PUT setelan', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);
    fireEvent.change(screen.getByLabelText('Daftar ketentuan butir 1'), {
      target: { value: 'Kandidat mengikuti aturan perusahaan.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan surat penawaran' }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
      data: {
        rekrutmenSuratPenawaran: expect.objectContaining({
          ketentuan: [{ teks: 'Kandidat mengikuti aturan perusahaan.', sub: [] }],
          komponen_kontrak: [{ nama: 'Gaji Pokok', teks: '' }],
        }),
      },
    }));
  });
});
