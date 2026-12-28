import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PengaturanRekrutmen,
  isiContohPesan,
  CONTOH_PLACEHOLDER,
} from './PengaturanRekrutmen';

const mocks = vi.hoisted(() => ({
  put: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('../../../lib/api', () => ({
  ApiError: class extends Error {},
  klien: { put: mocks.put, get: vi.fn() },
  pesanError: (_code: string, message: string) => message,
}));

vi.mock('../../../lib/query-aman', () => ({
  useQueryAman: (key: string[]) =>
    key[0] === 'kelola-lowongan-semua'
      ? { data: [{ id: 'dw-1', posisi: 'Crew event', jenis_kerja: 'PEKERJA_HARIAN', status: 'BUKA' }], isPending: false, isError: false, refetch: mocks.refetch }
      : key[0] === 'hris-settings'
      ? {
          data: {
            rekrutmenPenyetuju: ['u1'],
            rekrutmenRetensiBulan: 12,
            rekrutmenAlasanTolak: ['Tidak sesuai kualifikasi', 'Lainnya'],
            rekrutmenTag: ['Barista Berpengalaman', 'Kitchen'],
            rekrutmenTemplatePesan: {
              panggil_wawancara: 'Halo {nama}, kami mengundang Anda untuk posisi {posisi}.',
              panggil_coba_kerja: 'Halo {nama}, silakan hadir coba kerja pada {hari}.',
              ubah_jadwal: 'Halo {nama}, jadwal diubah ke {tanggal}.',
              penawaran: 'Halo {nama}, penawaran kerja untuk {posisi} dengan gaji {gaji}.',
            },
            rekrutmenKriteriaNilai: {
              KARYAWAN: ['Kerapian', 'Komunikasi'],
              PEKERJA_HARIAN: ['Ketepatan waktu'],
            },
            rekrutmenLokasiWawancara: 'Kedai Pusat',
            karirPersetujuan: {
              versi: 3,
              rekrutmen: 'Saya setuju datanya diproses untuk rekrutmen ini.',
              simpan: 'Saya setuju datanya disimpan untuk lowongan berikutnya.',
            },
            karirKontakHr: 'WhatsApp HR 0812-0000-0000',
            karirInstagram: '',
            rekrutmenSuratPenawaran: {
              perusahaan: 'Laksamana Muda',
              alamat: 'Jl. Sudirman 10',
              kota: 'Jakarta',
              kode_surat: '001/HR/2026',
              lampiran: '1 Berkas',
              perihal: 'Surat Penawaran',
              pembuka: 'Dengan hormat,',
              ketentuan: [{ teks: 'Bekerja 6 hari per minggu', sub: [] }],
              judul_sop: 'SOP Kedai',
              sop: [{ teks: 'Datang tepat waktu', sub: [] }],
              training_bulan: 3,
              kontrak_bulan: 12,
              waktu_kerja: '40 jam per minggu',
              waktu_libur: '1 hari per minggu',
              waktu_libur_kontrak: '1 hari per minggu',
              komponen_training: ['Gaji Pokok'],
              komponen_kontrak: [{ nama: 'Gaji Pokok', teks: 'Sesuai UMR' }],
            },
          },
          isPending: false,
          isError: false,
          refetch: mocks.refetch,
        }
      : {
          data: {
            pengguna: [{ id: 'u1', nama: 'Budi Santoso' }],
          },
          isPending: false,
          isError: false,
        },
}));

vi.mock('../../../lib/today', () => ({
  useToday: () => ({ data: { bolehKelola: true }, isSuccess: true }),
}));

describe('PengaturanRekrutmen helper: isiContohPesan', () => {
  it('mengganti placeholder dengan data contoh realistis', () => {
    const draf = 'Halo {nama}, posisi Anda adalah {posisi} di {lokasi}.';
    const hasil = isiContohPesan(draf);
    expect(hasil).toBe(
      `Halo ${CONTOH_PLACEHOLDER['{nama}']}, posisi Anda adalah ${CONTOH_PLACEHOLDER['{posisi}']} di ${CONTOH_PLACEHOLDER['{lokasi}']}.`,
    );
  });

  it('mengembalikan string kosong jika teks kosong atau null', () => {
    expect(isiContohPesan('')).toBe('');
    expect(isiContohPesan(null as unknown as string)).toBe('');
  });

  it('tidak mengubah teks tanpa placeholder', () => {
    const teksBiasa = 'Selamat pagi, mohon konfirmasi kehadiran Anda.';
    expect(isiContohPesan(teksBiasa)).toBe(teksBiasa);
  });
});

describe('PengaturanRekrutmen UI dan Interaksi', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('merender daftar bagian (jump list) untuk navigasi cepat HR', () => {
    render(<PengaturanRekrutmen />);
    // Jump list on aside (desktop) and mobile nav
    expect(
      screen.getByRole('navigation', { name: 'Navigasi bagian pengaturan rekrutmen' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Lompat ke bagian' }),
    ).toBeInTheDocument();

    expect(screen.getAllByRole('button', { name: /Alur lowongan/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Pesan ke kandidat/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Penilaian & keputusan/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Data kandidat/i })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Website karir/i })[0]).toBeInTheDocument();
  });

  it('menyediakan lowongan pekerja harian yang terbuka dan menyimpan pilihannya', async () => {
    render(<PengaturanRekrutmen />);
    const select = screen.getByRole('combobox', { name: 'Lowongan untuk pendaftaran pekerja harian' });
    expect(screen.getByRole('option', { name: 'Crew event' })).toBeInTheDocument();
    fireEvent.change(select, { target: { value: 'dw-1' } });
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/hris/settings', { data: { karirPoolDw: 'dw-1' } }));
  });

  it('merender WhatsApp live preview dengan nilai contoh', () => {
    render(<PengaturanRekrutmen />);
    // The active tab starts at "panggil_wawancara"
    expect(screen.getByText('Pratinjau pesan WhatsApp')).toBeInTheDocument();
    // In preview: "Halo Rina Safitri, kami mengundang Anda untuk posisi Barista."
    expect(
      screen.getByText(/Halo Rina Safitri, kami mengundang Anda untuk posisi Barista\./),
    ).toBeInTheDocument();
  });

  it('memperbarui live preview saat teks di textarea diketik', () => {
    render(<PengaturanRekrutmen />);
    const textarea = screen.getByLabelText('Isi pesan Panggil wawancara');
    fireEvent.change(textarea, {
      target: { value: 'Selamat {nama}, hadir jam {jam} di {lokasi}.' },
    });
    expect(
      screen.getByText(
        `Selamat ${CONTOH_PLACEHOLDER['{nama}']}, hadir jam ${CONTOH_PLACEHOLDER['{jam}']} di ${CONTOH_PLACEHOLDER['{lokasi}']}.`,
      ),
    ).toBeInTheDocument();
  });

  it('menyisipkan placeholder ke posisi kursor, bukan di akhir teks', () => {
    render(<PengaturanRekrutmen />);
    const textarea = screen.getByLabelText('Isi pesan Panggil wawancara') as HTMLTextAreaElement;

    // Set initial text and put cursor between "Halo " and " selamat"
    fireEvent.change(textarea, { target: { value: 'Halo  selamat datang!' } });
    textarea.selectionStart = 5;
    textarea.selectionEnd = 5;

    // Click placeholder chip "{nama}"
    const chipNama = screen.getByRole('button', { name: '{nama}' });
    fireEvent.click(chipNama);

    expect(textarea.value).toBe('Halo {nama} selamat datang!');
  });

  it('berganti templat WhatsApp saat tab ditekan', () => {
    render(<PengaturanRekrutmen />);
    const tabCobaKerja = screen.getByRole('button', { name: 'Panggil coba kerja' });
    fireEvent.click(tabCobaKerja);

    // Textarea and preview switch to coba kerja template
    expect(screen.getByLabelText('Isi pesan Panggil coba kerja')).toBeInTheDocument();
    expect(
      screen.getByText(/Halo Rina Safitri, silakan hadir coba kerja pada Senin\./),
    ).toBeInTheDocument();
  });

  it('menyimpan pembaruan templat pesan melalui PUT /hris/settings', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);
    const textarea = screen.getByLabelText('Isi pesan Panggil wawancara');
    fireEvent.change(textarea, {
      target: { value: 'Pesan wawancara baru untuk {nama}.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan pesan' }));

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: {
          rekrutmenTemplatePesan: expect.objectContaining({
            panggil_wawancara: 'Pesan wawancara baru untuk {nama}.',
          }),
        },
      }),
    );
  });

  it('merender kriteria wawancara untuk Karyawan dan Pekerja Harian lalu menyimpannya', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);

    expect(screen.getByText('Karyawan')).toBeInTheDocument();
    expect(screen.getByText('Pekerja Harian')).toBeInTheDocument();

    const simpanKriteria = screen.getByRole('button', { name: 'Simpan kriteria' });
    fireEvent.click(simpanKriteria);

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: {
          rekrutmenKriteriaNilai: {
            KARYAWAN: ['Kerapian', 'Komunikasi'],
            PEKERJA_HARIAN: ['Ketepatan waktu'],
          },
        },
      }),
    );
  });

  it('merender lokasi wawancara bawaan dan menyimpannya', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);

    const inputLokasi = screen.getByLabelText('Lokasi wawancara bawaan');
    fireEvent.change(inputLokasi, { target: { value: 'Kedai Cabang Baru' } });

    // The simpan button inside the Lokasi card
    const tombolSimpan = screen.getAllByRole('button', { name: 'Simpan' })[0]!;
    fireEvent.click(tombolSimpan);

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: {
          rekrutmenLokasiWawancara: 'Kedai Cabang Baru',
        },
      }),
    );
  });

  it('menyimpan target hari per level jabatan beserta target tanpa level', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);

    // No stored value: the editor starts from the built-in 14/21/30/45.
    expect(screen.getByLabelText('Crew')).toHaveValue(14);
    expect(screen.getByLabelText('Manager')).toHaveValue(45);
    fireEvent.change(screen.getByLabelText('Manager'), { target: { value: '60' } });
    fireEvent.change(screen.getByLabelText('Tanpa level'), { target: { value: '25' } });
    const kartu = screen.getByLabelText('Crew').closest('section, div[class*="max-w-xl"]') as HTMLElement;
    fireEvent.click(kartu.querySelector('button')!);

    await waitFor(() => expect(mocks.put).toHaveBeenCalled());
    const data = mocks.put.mock.calls[0]![1].data;
    expect(data.rekrutmenTargetLevel).toEqual({ CREW: 14, STAFF: 21, LEAD: 30, MANAGER: 60 });
    expect(data.rekrutmenTargetHari).toBe(25);
  });

  it('menambah dan menghapus tag kandidat', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);

    const inputTag = screen.getByLabelText('Tag kandidat baru');
    fireEvent.change(inputTag, { target: { value: 'Kasir Berpengalaman' } });

    const tombolTambah = screen.getAllByRole('button', { name: 'Tambah' })[1]!;
    fireEvent.click(tombolTambah);

    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: {
          rekrutmenTag: ['Barista Berpengalaman', 'Kitchen', 'Kasir Berpengalaman'],
        },
      }),
    );
  });
  it('menampilkan versi persetujuan dan baru memperingatkan kenaikan versi saat teks berubah', () => {
    render(<PengaturanRekrutmen />);
    expect(screen.getByText('Versi 3 sedang dipakai di formulir')).toBeInTheDocument();
    expect(screen.queryByText(/menaikkan versi dari 3 ke 4/)).toBeNull();
    const simpan = screen.getByRole('button', { name: 'Simpan teks persetujuan' });
    expect((simpan as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(
      screen.getByLabelText(/Persetujuan proses rekrutmen/),
      { target: { value: 'Teks hasil cek pengacara.' } },
    );
    expect(screen.getByText(/menaikkan versi dari 3 ke 4/)).toBeInTheDocument();
    expect((simpan as HTMLButtonElement).disabled).toBe(false);
  });

  it('menyimpan teks persetujuan, kontak HR, dan link Instagram lewat PUT /hris/settings', async () => {
    mocks.put.mockResolvedValue({});
    render(<PengaturanRekrutmen />);
    fireEvent.change(
      screen.getByLabelText(/Persetujuan proses rekrutmen/),
      { target: { value: '  Teks hasil cek pengacara.  ' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Simpan teks persetujuan' }));
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: {
          karirPersetujuan: {
            versi: 3,
            rekrutmen: 'Teks hasil cek pengacara.',
            simpan: 'Saya setuju datanya disimpan untuk lowongan berikutnya.',
          },
        },
      }),
    );

    fireEvent.change(screen.getByLabelText('Kontak HR di website'), {
      target: { value: 'hr@example.test' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Simpan' }).at(-2)!);
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: { karirKontakHr: 'hr@example.test' },
      }),
    );

    fireEvent.change(screen.getByLabelText('Link Instagram'), {
      target: { value: 'instagram.com/tanpa-skema' },
    });
    expect(
      screen.getByText('Link harus diawali http:// atau https://.'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Link Instagram'), {
      target: { value: 'https://instagram.com/laksamanamuda.id' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Simpan' }).at(-1)!);
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/hris/settings', {
        data: { karirInstagram: 'https://instagram.com/laksamanamuda.id' },
      }),
    );
  });
});
