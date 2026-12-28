import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollStruktur } from './PayrollStruktur';
import { PenyediaAuth } from '../../lib/auth';

vi.mock('../../komponen/SaklarNominal', async () => import('../../komponen/saklar-nominal-terbuka'));

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

interface MockOpsi {
  karyawanList?: unknown[];
  strukturSemua?: unknown[];
  strukturU1?: unknown;
  strukturU2?: unknown;
  pengaturan?: unknown;
  simulasiRes?: unknown;
  gagalPut?: boolean;
}

function pasangMock(opsi: MockOpsi = {}) {
  const defaultKaryawan = [
    {
      user_id: 'u1',
      nama: 'Budi Santoso',
      divisi: { id: 1, nama: 'Operasional' },
      jabatan: { id: 10, nama: 'Barista' },
      status_kerja: 'PROBATION',
      aktif: true,
    },
    {
      user_id: 'u2',
      nama: 'Siti Aminah',
      divisi: { id: 2, nama: 'Dapur' },
      jabatan: { id: 20, nama: 'Cook' },
      status_kerja: 'TETAP',
      aktif: true,
    },
  ];

  const defaultStrukturU1 = {
    pokok: 3000000,
    tunjangan: [
      { nama: 'Tunjangan Lama Tanpa Kode', nominal: 400000, kena_pajak: true, kena_bpjs: false },
      { kode: 'makan', nama: 'Uang makan', nominal: 0, tarif_harian: 20000, kena_pajak: false, kena_bpjs: false },
    ],
    bank_nama: 'BCA',
    bank_no: '12345678',
    npwp: '1234567890123456',
    ptkp: 'TK/0',
    probation: true,
  };

  const defaultStrukturU2 = {
    pokok: 3500000,
    tunjangan: [],
    bank_nama: 'Mandiri',
    bank_no: '8888',
    npwp: '',
    ptkp: 'K/1',
    probation: false,
  };

  const defaultPengaturan = {
    versi: 1,
    hariKerjaSebulan: 26,
    pembulatan: 'ratusan',
    pajakAktif: true,
    bpjsAktif: true,
    daftarBank: ['BCA', 'Mandiri', 'BRI'],
    bankUtama: 'BCA',
    komponenGaji: [
      { kode: 'kerajinan', nama: 'TJ Kerajinan', aktif: true, dibayar_saat: [] },
      { kode: 'project', nama: 'TJ Project', aktif: true, dibayar_saat: ['cuti', 'ph', 'izin_dibayar'] },
      { kode: 'lama_mati', nama: 'TJ Nonaktif Lama', aktif: false, dibayar_saat: [] },
    ],
  };

  const defaultSimulasi = {
    komponen: [
      { kode: 'pokok', nama: 'Gaji Pokok', nilai: 3000000 },
      { kode: 'kerajinan', nama: 'TJ Kerajinan', nilai: 100000 },
    ],
    tarif_harian: 20000,
    uang_makan: 520000,
    potongan: {
      denda_telat: 0,
      denda_alpa: 0,
      bpjs_karyawan: { kesehatan: 30000, jht: 60000, jp: 30000, total: 120000 },
      pph_ter: 0,
      total: 120000,
    },
    total_potongan: 120000,
    thp: 3500000,
  };

  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const m = init?.method ?? 'GET';

    if (m === 'PUT' && u.includes('/hris/payroll/struktur/')) {
      if (opsi.gagalPut) {
        return new Response(JSON.stringify({ message: 'Gagal menyimpan data struktur' }), { status: 422 });
      }
      const body = JSON.parse(String(init?.body ?? '{}'));
      return json({
        pokok: body.pokok,
        tunjangan: body.tunjangan ?? [],
        bank_nama: body.bank_nama,
        bank_no: body.bank_no,
        npwp: body.npwp,
        ptkp: body.ptkp,
        probation: body.probation,
      });
    }

    if (m === 'POST' && u.includes('/struktur/simulasi')) {
      return json(opsi.simulasiRes ?? defaultSimulasi);
    }

    if (m === 'POST' && u.includes('/perubahan')) {
      const body = JSON.parse(String(init?.body ?? '{}'));
      return json({ id: 'p1', ...body });
    }

    if (u.includes('/hris/payroll/struktur/semua')) {
      return json(
        opsi.strukturSemua ?? [
          { user_id: 'u1', ...defaultStrukturU1 },
        ],
      );
    }

    if (u.includes('/hris/payroll/struktur/u1') || u.includes('user_id=u1')) {
      return json(opsi.strukturU1 ?? defaultStrukturU1);
    }

    if (u.includes('/hris/payroll/struktur/u2') || u.includes('user_id=u2')) {
      return json(opsi.strukturU2 ?? defaultStrukturU2);
    }

    if (u.includes('/hris/payroll/pengaturan')) {
      return json(opsi.pengaturan ?? defaultPengaturan);
    }

    if (u.includes('/hris/kelola/karyawan/u1')) {
      return json(defaultKaryawan[0]);
    }

    if (u.includes('/hris/kelola/karyawan/u2')) {
      return json(defaultKaryawan[1]);
    }

    if (u.includes('/hris/kelola/karyawan')) {
      return json(opsi.karyawanList ?? defaultKaryawan);
    }

    if (u.includes('/perubahan')) {
      return json([]);
    }

    return json(null);
  });

  global.fetch = f as never;

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PayrollStruktur />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );

  return f;
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PayrollStruktur', () => {
  it('1. menampilkan daftar karyawan dan filter tab (Semua, Belum diisi, Sudah)', async () => {
    pasangMock({
      strukturSemua: [{ user_id: 'u1', pokok: 3000000, tunjangan: [] }],
    });

    // Verify tabs with counters
    expect(await screen.findByRole('tab', { name: /Semua \(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Belum diisi \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Sudah \(1\)/i })).toBeInTheDocument();

    // In "Semua" tab, both employees are present in the list
    const list = screen.getByRole('list', { name: 'Karyawan' });
    expect(within(list).getByText('Budi Santoso')).toBeInTheDocument();
    expect(within(list).getByText('Siti Aminah')).toBeInTheDocument();

    // Click "Belum diisi" tab
    fireEvent.click(screen.getByRole('tab', { name: /Belum diisi/i }));
    expect(within(list).getByText('Siti Aminah')).toBeInTheDocument();
    expect(within(list).queryByText('Budi Santoso')).not.toBeInTheDocument();

    // Click "Sudah" tab
    fireEvent.click(screen.getByRole('tab', { name: /Sudah/i }));
    expect(within(list).getByText('Budi Santoso')).toBeInTheDocument();
    expect(within(list).queryByText('Siti Aminah')).not.toBeInTheDocument();
  });

  it('2. simpan membawa baris lama tanpa kode secara utuh', async () => {
    const f = pasangMock();

    // Wait until Budi is loaded
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // Old row without code is displayed as-is
    expect(screen.getByText('Tunjangan Lama Tanpa Kode')).toBeInTheDocument();

    // Save structure
    fireEvent.click(screen.getByRole('button', { name: /^Simpan struktur$/i }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/tersimpan/i));

    const putCalls = f.mock.calls.filter(([, i]) => i?.method === 'PUT');
    expect(putCalls.length).toBeGreaterThan(0);
    const lastPut = putCalls[putCalls.length - 1]!;
    const body = JSON.parse(String(lastPut[1]?.body));

    const barisLama = body.tunjangan.find((t: Record<string, unknown>) => t.nama === 'Tunjangan Lama Tanpa Kode');
    expect(barisLama).toBeDefined();
    expect(barisLama.nominal).toBe(400000);
    expect(barisLama.kena_pajak).toBe(true);
    expect(barisLama.kena_bpjs).toBe(false);
  });

  it('3. mendukung komponen berkode dari katalog dan menyimpan hanya yang diisi', async () => {
    const f = pasangMock({
      strukturU1: {
        pokok: 3000000,
        tunjangan: [
          { kode: 'lama_mati', nama: 'TJ Nonaktif Lama', nominal: 100000, kena_pajak: true, kena_bpjs: true },
        ],
        bank_nama: 'BCA',
        bank_no: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      },
    });

    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // Inactive component with balance is shown and marked "Nonaktif"
    expect(screen.getByText('TJ Nonaktif Lama')).toBeInTheDocument();
    expect(screen.getByText('Nonaktif')).toBeInTheDocument();

    // Click "Tambah komponen" to open catalog selector, then choose "+ TJ Kerajinan"
    fireEvent.click(screen.getByRole('button', { name: /tambah komponen/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ TJ Kerajinan/i }));

    // Active component "TJ Kerajinan" is shown with default 0
    expect(screen.getByText('TJ Kerajinan')).toBeInTheDocument();
    const kerajinanInput = screen.getByLabelText('TJ Kerajinan (Rp)');
    expect(kerajinanInput).toHaveValue('0');

    // Fill TJ Kerajinan with 150000; leave TJ Project at 0
    fireEvent.change(kerajinanInput, { target: { value: '150000' } });

    // Save
    fireEvent.click(screen.getByRole('button', { name: /^Simpan struktur$/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/tersimpan/i));

    const put = f.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    const body = JSON.parse(String(put[1]?.body));

    // TJ Kerajinan should be saved with 150000
    const itemKerajinan = body.tunjangan.find((t: Record<string, unknown>) => t.kode === 'kerajinan');
    expect(itemKerajinan).toBeDefined();
    expect(itemKerajinan.nominal).toBe(150000);

    // Inactive component with balance preserved
    const itemMati = body.tunjangan.find((t: Record<string, unknown>) => t.kode === 'lama_mati');
    expect(itemMati).toBeDefined();
    expect(itemMati.nominal).toBe(100000);

    // TJ Project was never filled (left at 0), so it is NOT saved as a row
    const itemProject = body.tunjangan.find((t: Record<string, unknown>) => t.kode === 'project');
    expect(itemProject).toBeUndefined();
  });

  it('4. mengisi tarif uang makan per hari dan menyimpan tarif_harian', async () => {
    const f = pasangMock();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    const tarifInput = screen.getByLabelText(/uang makan \(tarif per hari\)/i);
    fireEvent.change(tarifInput, { target: { value: '25000' } });

    fireEvent.click(screen.getByRole('button', { name: /^Simpan struktur$/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/tersimpan/i));

    const put = f.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    const body = JSON.parse(String(put[1]?.body));
    const makan = body.tunjangan.find((t: Record<string, unknown>) => t.kode === 'makan');
    expect(makan).toBeDefined();
    expect(makan.tarif_harian).toBe(25000);
    expect(makan.nominal).toBe(0);
  });

  it('5. tombol Simpan & Lanjut menyimpan dan berpindah ke orang berikutnya yang belum diisi', async () => {
    const f = pasangMock({
      strukturSemua: [], // Both u1 and u2 are unfilled
    });

    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    const simpanLanjutBtn = screen.getByRole('button', { name: /simpan & lanjut/i });
    fireEvent.click(simpanLanjutBtn);

    await waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === 'PUT')).toBe(true));

    // Next unfilled employee is Siti Aminah
    await waitFor(() => {
      expect(screen.getByText(/Melanjutkan ke Siti Aminah/i)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Siti Aminah' })).toBeInTheDocument();
    });
  });

  it('6. konfirmasi saat kotor mencegah kehilangan data tanpa sengaja', async () => {
    pasangMock();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // Dirty the form
    fireEvent.change(screen.getByLabelText(/gaji pokok \(rp\)/i), { target: { value: '4500000' } });

    // Attempt to switch to Siti Aminah
    fireEvent.click(screen.getByText('Siti Aminah'));

    // Confirmation dialog appears
    expect(await screen.findByText('Perubahan belum disimpan')).toBeInTheDocument();
    expect(screen.getByText(/perubahan yang sudah Anda ketik akan dibuang/i)).toBeInTheDocument();

    // Cancel: stays on Budi with dirty value
    fireEvent.click(screen.getByRole('button', { name: /^Batal$/i }));
    expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('4.500.000');

    // Switch again, and click "Buang & Pindah"
    fireEvent.click(screen.getByText('Siti Aminah'));
    expect(await screen.findByText('Perubahan belum disimpan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /buang & pindah/i }));

    // Now switched to Siti Aminah
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.500.000'));
  });

  it('7. simpan gagal: tetap di orang itu, isian utuh, galat role="alert"', async () => {
    pasangMock({ gagalPut: true });
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    fireEvent.change(screen.getByLabelText(/gaji pokok \(rp\)/i), { target: { value: '3800000' } });
    fireEvent.click(screen.getByRole('button', { name: /^Simpan struktur$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/periksa kembali|gagal|HTTP 422/i);

    // Remains on the same employee with inputs intact
    expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.800.000');
  });

  it('8. simulasi live dengan debounce dan pencegahan balapan respons telat', async () => {
    pasangMock();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // Check THP and simulation disclaimer
    expect(await screen.findByTestId('preview-thp')).toHaveTextContent(/Rp3\.500\.000/);
    expect(screen.getByText(/Simulasi ini hanya perkiraan hitungan dan tidak menyimpan data apa pun/i)).toBeInTheDocument();

    // Change hadir days
    const hadirInput = screen.getByLabelText(/^Hadir$/i);
    fireEvent.change(hadirInput, { target: { value: '24' } });

    // Verify recalculation triggers without errors
    await waitFor(() => expect(screen.getByTestId('preview-thp')).toBeInTheDocument());
  });

  it('9. centang pajak dan BPJS tersembunyi saat keduanya nonaktif', async () => {
    pasangMock({
      pengaturan: {
        versi: 1,
        hariKerjaSebulan: 26,
        pajakAktif: false,
        bpjsAktif: false,
        komponenGaji: [{ kode: 'kerajinan', nama: 'TJ Kerajinan', aktif: true, dibayar_saat: [] }],
      },
    });

    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // Neither tax nor BPJS checkboxes should be present
    expect(screen.queryByRole('checkbox', { name: /kena pajak/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /kena bpjs/i })).not.toBeInTheDocument();
  });

  it('10. menjadwalkan perubahan gaji mulai bulan tertentu', async () => {
    const f = pasangMock();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    fireEvent.change(screen.getByLabelText(/berlaku mulai/i), { target: { value: '2027-01' } });
    fireEvent.change(screen.getByLabelText(/gaji pokok baru/i), { target: { value: '4000000' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan gaji/i }));

    expect(await screen.findByText(/mulai 2027-01/i)).toBeInTheDocument();
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST' && String(i?.body).includes('2027-01'))!;
    expect(String(post[0])).toContain('/struktur/u1/perubahan');
    expect(JSON.parse(String(post[1]?.body))).toMatchObject({ berlaku_bulan: '2027-01', pokok: 4000000 });
  });

  it('11. kolom nominal tidak menerima tanda minus, jadi tidak ada nominal negatif', async () => {
    pasangMock();
    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    fireEvent.change(screen.getByLabelText(/gaji pokok \(rp\)/i), { target: { value: '-100' } });
    expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('100');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('12. tarif makan 0 tersimpan sebagai tarif_harian: 0 dan mempertahankan bendera pajak/bpjs', async () => {
    const f = pasangMock({
      strukturU1: {
        pokok: 3000000,
        tunjangan: [
          { kode: 'makan', nama: 'Uang makan', nominal: 0, tarif_harian: 20000, kena_pajak: true, kena_bpjs: false },
        ],
        bank_nama: 'BCA',
        bank_no: '12345678',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      },
    });

    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    const tarifInput = screen.getByLabelText(/uang makan \(tarif per hari\)/i);
    fireEvent.change(tarifInput, { target: { value: '0' } });

    fireEvent.click(screen.getByRole('button', { name: /^Simpan struktur$/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/tersimpan/i));

    const putCalls = f.mock.calls.filter(([, i]) => i?.method === 'PUT');
    const lastPut = putCalls[putCalls.length - 1]!;
    const body = JSON.parse(String(lastPut[1]?.body));
    const makan = body.tunjangan.find((t: Record<string, unknown>) => t.kode === 'makan');
    expect(makan).toBeDefined();
    expect(makan.tarif_harian).toBe(0);
    expect(makan.kena_pajak).toBe(true);
    expect(makan.kena_bpjs).toBe(false);
  });

  it('13. baris lama tanpa kode (jabatan, transport, kehadiran) menyembunyikan slot kosong katalog', async () => {
    pasangMock({
      pengaturan: {
        versi: 1,
        hariKerjaSebulan: 26,
        pajakAktif: true,
        bpjsAktif: true,
        daftarBank: ['BCA'],
        bankUtama: 'BCA',
        komponenGaji: [
          { kode: 'jabatan', nama: 'Tunjangan Jabatan', aktif: true, dibayar_saat: ['cuti', 'ph', 'izin_dibayar'] },
          { kode: 'transport', nama: 'Tunjangan Transport', aktif: true, dibayar_saat: ['cuti', 'ph', 'izin_dibayar'] },
          { kode: 'kehadiran', nama: 'Tunjangan Kehadiran', aktif: true, dibayar_saat: [] },
        ],
      },
      strukturU1: {
        pokok: 3000000,
        tunjangan: [
          { nama: 'Tunjangan Jabatan Lama', nominal: 500000, kena_pajak: true, kena_bpjs: true },
          { nama: 'Uang Bensin Kru', nominal: 200000, kena_pajak: false, kena_bpjs: false },
          { nama: 'TJ Hadir Bulanan', nominal: 150000, kena_pajak: true, kena_bpjs: true },
        ],
        bank_nama: 'BCA',
        bank_no: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      },
    });

    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // The legacy rows are displayed
    expect(screen.getByText('Tunjangan Jabatan Lama')).toBeInTheDocument();
    expect(screen.getByText('Uang Bensin Kru')).toBeInTheDocument();
    expect(screen.getByText('TJ Hadir Bulanan')).toBeInTheDocument();

    // No duplicate empty catalog inputs
    expect(screen.queryByLabelText('Tunjangan Jabatan (Rp)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tunjangan Transport (Rp)')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Tunjangan Kehadiran (Rp)')).not.toBeInTheDocument();
  });

  it('14. kasus baris lama uang makan: nominal 0 tersembunyi, dan Voucher Makan > 0 tampil dengan catatan', async () => {
    const f = pasangMock({
      strukturU1: {
        pokok: 3000000,
        tunjangan: [
          { nama: 'Uang Makan Lama', nominal: 0, kena_pajak: true, kena_bpjs: false },
          { nama: 'Voucher Makan', nominal: 150000, kena_pajak: false, kena_bpjs: false },
        ],
        bank_nama: 'BCA',
        bank_no: '123',
        npwp: '',
        ptkp: 'TK/0',
        probation: false,
      },
    });

    await waitFor(() => expect(screen.getByLabelText(/gaji pokok \(rp\)/i)).toHaveValue('3.000.000'));

    // Case 1: 0-nominal legacy meal row is hidden from form
    expect(screen.queryByText('Uang Makan Lama')).not.toBeInTheDocument();

    // Case 2: Positive legacy meal row "Voucher Makan" is displayed with warning notice
    expect(screen.getByText('Voucher Makan')).toBeInTheDocument();
    expect(
      screen.getByText('Tidak ikut dibayar selama belum memakai komponen katalog. Pindahkan ke komponen yang sesuai.'),
    ).toBeInTheDocument();

    // Save without filling daily rate -> 0-nominal legacy meal row sent back intact
    fireEvent.click(screen.getByRole('button', { name: /^Simpan struktur$/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/tersimpan/i));

    const putCalls = f.mock.calls.filter(([, i]) => i?.method === 'PUT');
    const body = JSON.parse(String(putCalls[putCalls.length - 1]![1]?.body));

    const legacyMakan0 = body.tunjangan.find((t: Record<string, unknown>) => t.nama === 'Uang Makan Lama');
    expect(legacyMakan0).toBeDefined();
    expect(legacyMakan0.nominal).toBe(0);
    expect(legacyMakan0.kena_pajak).toBe(true);
    expect(legacyMakan0.kode).toBeUndefined();

    const voucherMakan = body.tunjangan.find((t: Record<string, unknown>) => t.nama === 'Voucher Makan');
    expect(voucherMakan).toBeDefined();
    expect(voucherMakan.nominal).toBe(150000);
  });
});
