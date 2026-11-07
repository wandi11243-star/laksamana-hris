import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollPengaturan } from './PayrollPengaturan';
import {
  buatKodeOtomatis,
  susunKalimatAturan,
} from './PengaturanKomponen';
import { PenyediaAuth } from '../../lib/auth';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const PENGATURAN_MOCK = {
  versi: 3,
  tarifLemburJam: 10000,
  maksLemburJamHari: 4,
  pembagiJam: 173,
  overtimeLeaveJam: 10,
  overtimeLeaveBerlakuBulan: 3,
  hariKerjaSebulan: 26,
  pembulatan: 'ratusan',
  thrHMinus: 7,
  bankUtama: 'BCA',
  daftarBank: ['BCA', 'BRI'],
  plafonKlaim: { bbm: 0, parkir: 200000, atk: 0, medis: 0, dinas: 0 },
  dendaProbation: { aktif: true, telatPerKejadian: 0, alpaPerHari: 0 },
  pajakAktif: false,
  bpjsAktif: false,
  jabatanEligible: [],
  terPerTahun: [],
  bpjsPerTahun: [],
  komponenGaji: [
    {
      kode: 'kesehatan',
      nama: 'TJ Kesehatan',
      aktif: true,
      dibayar_saat: ['cuti', 'ph', 'izin_dibayar'],
    },
    {
      kode: 'kerajinan',
      nama: 'TJ Kerajinan',
      aktif: true,
      dibayar_saat: [],
    },
  ],
};

function setupFetch(opsi: { lingkup?: string; bolehAturKomponen?: boolean; gagalPut?: boolean } = {}) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'PUT') {
      if (opsi.gagalPut) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'server_error',
              message: 'Galat server internal saat simpan.',
            },
          }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      return json({ ...PENGATURAN_MOCK, ...body, versi: 4 });
    }
    if (u.includes('/hris/payroll/pengaturan')) return json(PENGATURAN_MOCK);
    if (u.includes('/hris/settings')) return json({ finance: [] });
    if (u.includes('/hris/pengguna')) return json({ pengguna: [] });
    if (u.includes('/hris/me/today')) {
      return json({
        lingkup: opsi.lingkup ?? 'semua',
        bolehKelola: true,
        bolehAturKomponen: opsi.bolehAturKomponen ?? true,
        perhatian: [],
      });
    }
    return json({});
  });
  global.fetch = f as never;
  return f;
}

function renderLayar() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PayrollPengaturan />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'token_uji');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PengaturanKomponen', () => {
  describe('helper kalimat dan kode', () => {
    it('centang mengubah kalimat aturan sesuai logika hari berbayar', () => {
      // All paid
      expect(susunKalimatAturan(['cuti', 'ph', 'izin_dibayar'])).toBe(
        'Tetap dibayar saat cuti, PH, dan izin dibayar',
      );
      // Only izin_dibayar paid -> reduced on cuti and ph
      expect(susunKalimatAturan(['izin_dibayar'])).toBe('Berkurang saat cuti dan PH');
      // None paid
      expect(susunKalimatAturan([])).toBe('Berkurang saat cuti, PH, dan izin dibayar');
      // Only cuti and ph paid -> reduced on izin dibayar
      expect(susunKalimatAturan(['cuti', 'ph'])).toBe('Berkurang saat izin dibayar');
      // Only ph and izin_dibayar paid -> reduced on cuti
      expect(susunKalimatAturan(['ph', 'izin_dibayar'])).toBe('Berkurang saat cuti');
      // Only cuti and izin_dibayar paid -> reduced on PH
      expect(susunKalimatAturan(['cuti', 'izin_dibayar'])).toBe('Berkurang saat PH');
    });

    it('kode otomatis dan bentrok menghasilkan kode unik berformat benar', () => {
      // Normal generation
      expect(buatKodeOtomatis('TJ Komunikasi & Kuota', [])).toBe('tj_komunikasi_kuota');
      expect(buatKodeOtomatis('TJ Makan Siang', ['tj_makan_siang'])).toBe('tj_makan_siang_2');
      expect(buatKodeOtomatis('Uang Lembur', ['uang_lembur', 'uang_lembur_2'])).toBe('uang_lembur_3');
    });
  });

  describe('interaksi komponen di layar', () => {
    it('menampilkan baris baku terkunci dan katalog bawaan', async () => {
      setupFetch({ lingkup: 'semua' });
      renderLayar();

      // Warning banner always visible
      expect(
        await screen.findByText(
          /Mengubah aturan komponen akan menggugurkan persetujuan draf yang berjalan. Draf perlu disetujui ulang oleh Finance./i,
        ),
      ).toBeTruthy();

      // Locked rows (rendered in both desktop table and mobile card view)
      expect(screen.getAllByText('Gaji pokok').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Uang makan').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Dibayar per hari hadir').length).toBeGreaterThan(0);

      // Catalog items from server
      expect(screen.getAllByText('TJ Kesehatan').length).toBeGreaterThan(0);
      expect(screen.getAllByText('TJ Kerajinan').length).toBeGreaterThan(0);
    });

    it('tambah komponen baru berhasil masuk ke daftar', async () => {
      setupFetch({ lingkup: 'semua' });
      renderLayar();

      const tombolTambah = await screen.findByRole('button', { name: /tambah komponen/i });
      fireEvent.click(tombolTambah);

      // Form appears
      const inputNama = screen.getByLabelText(/nama komponen/i);
      const inputKode = screen.getByLabelText(/kode komponen/i);

      fireEvent.change(inputNama, { target: { value: 'TJ Komunikasi' } });
      // Auto-generated code
      expect((inputKode as HTMLInputElement).value).toBe('tj_komunikasi');

      // Submit to list
      const tombolSimpanDaftar = screen.getByRole('button', { name: /tambahkan ke daftar/i });
      fireEvent.click(tombolSimpanDaftar);

      // Appears in table
      await waitFor(() => {
        expect(screen.getAllByText('TJ Komunikasi').length).toBeGreaterThan(0);
        expect(screen.getAllByText('(tj_komunikasi)').length).toBeGreaterThan(0);
      });
    });

    it('kode bentrok dengan kode yang sudah ada atau komponen baku ditolak', async () => {
      setupFetch({ lingkup: 'semua' });
      renderLayar();

      const tombolTambah = await screen.findByRole('button', { name: /tambah komponen/i });
      fireEvent.click(tombolTambah);

      const inputNama = screen.getByLabelText(/nama komponen/i);
      const inputKode = screen.getByLabelText(/kode komponen/i);
      const tombolSimpanDaftar = screen.getByRole('button', { name: /tambahkan ke daftar/i });

      // Bentrok dengan baris baku 'pokok'
      fireEvent.change(inputNama, { target: { value: 'Pokok Dua' } });
      fireEvent.change(inputKode, { target: { value: 'pokok' } });
      fireEvent.click(tombolSimpanDaftar);
      expect(screen.getByText(/komponen baku dan tidak boleh digunakan/i)).toBeTruthy();

      // Bentrok dengan komponen yang sudah ada 'kesehatan'
      fireEvent.change(inputKode, { target: { value: 'kesehatan' } });
      fireEvent.click(tombolSimpanDaftar);
      expect(screen.getByText(/sudah digunakan/i)).toBeTruthy();
    });

    it('centang di tabel langsung mengubah kalimat aturan ringkas', async () => {
      setupFetch({ lingkup: 'semua' });
      renderLayar();

      const elemenKesehatan = await screen.findAllByText('TJ Kesehatan');
      expect(elemenKesehatan.length).toBeGreaterThan(0);

      // Checkbox for cuti on TJ Kesehatan (desktop)
      const chkCuti = screen.getAllByRole('checkbox', {
        name: /dibayar saat cuti untuk tj kesehatan/i,
      })[0]!;

      expect(chkCuti).toBeChecked();
      expect(
        screen.getAllByText('Tetap dibayar saat cuti, PH, dan izin dibayar').length,
      ).toBeGreaterThan(0);

      // Uncheck cuti
      fireEvent.click(chkCuti);

      // Live summary sentence changed
      await waitFor(() => {
        expect(screen.getAllByText('Berkurang saat cuti').length).toBeGreaterThan(0);
      });
    });

    it('nonaktifkan dan aktifkan kembali mengubah status komponen', async () => {
      setupFetch({ lingkup: 'semua' });
      renderLayar();

      const elemenKesehatan = await screen.findAllByText('TJ Kesehatan');
      expect(elemenKesehatan.length).toBeGreaterThan(0);

      // Click Nonaktifkan
      const tombolNonaktif = screen.getAllByRole('button', {
        name: /nonaktifkan tj kesehatan/i,
      })[0]!;
      fireEvent.click(tombolNonaktif);

      // Button becomes Aktifkan
      await waitFor(() => {
        expect(
          screen.getAllByRole('button', { name: /aktifkan tj kesehatan/i }).length,
        ).toBeGreaterThan(0);
      });

      // Click Aktifkan
      const tombolAktif = screen.getAllByRole('button', {
        name: /aktifkan tj kesehatan/i,
      })[0]!;
      fireEvent.click(tombolAktif);

      await waitFor(() => {
        expect(
          screen.getAllByRole('button', { name: /nonaktifkan tj kesehatan/i }).length,
        ).toBeGreaterThan(0);
      });
    });

    it('simpan hanya mengirim komponenGaji dan memunculkan dialog konfirmasi', async () => {
      const f = setupFetch({ lingkup: 'semua' });
      renderLayar();

      const elemenKesehatan = await screen.findAllByText('TJ Kesehatan');
      expect(elemenKesehatan.length).toBeGreaterThan(0);

      // Uncheck cuti to make dirty
      const chkCuti = screen.getAllByRole('checkbox', {
        name: /dibayar saat cuti untuk tj kesehatan/i,
      })[0]!;
      fireEvent.click(chkCuti);

      // Save button is now enabled
      const tombolSimpan = screen.getByRole('button', { name: /simpan komponen gaji/i });
      expect(tombolSimpan).toBeEnabled();
      fireEvent.click(tombolSimpan);

      // Confirmation dialog pops up mentioning the change
      expect(await screen.findByText(/konfirmasi perubahan komponen gaji/i)).toBeTruthy();
      expect(screen.getByText(/ubah aturan "tj kesehatan"/i)).toBeTruthy();

      // Confirm save
      const tombolKonfirmasi = screen.getByRole('button', { name: /ya, simpan perubahan/i });
      fireEvent.click(tombolKonfirmasi);

      // Check request payload: PUT call must contain ONLY komponenGaji
      await waitFor(() => {
        const putCall = f.mock.calls.find(([, init]) => init?.method === 'PUT');
        expect(putCall).toBeTruthy();
        const payload = JSON.parse(String(putCall![1]?.body)) as Record<string, unknown>;
        const keys = Object.keys(payload);
        expect(keys).toEqual(['komponenGaji']);
      });

      expect(await screen.findByText(/aturan komponen gaji berhasil disimpan/i)).toBeTruthy();
    });

    it('gagal simpan menampilkan pesan galat dekat tabel tanpa menghilangkan isian', async () => {
      setupFetch({ lingkup: 'semua', gagalPut: true });
      renderLayar();

      const elemenKesehatan = await screen.findAllByText('TJ Kesehatan');
      expect(elemenKesehatan.length).toBeGreaterThan(0);

      // Toggle nonaktifkan
      const tombolNonaktif = screen.getAllByRole('button', {
        name: /nonaktifkan tj kesehatan/i,
      })[0]!;
      fireEvent.click(tombolNonaktif);

      // Click simpan
      const tombolSimpan = screen.getByRole('button', { name: /simpan komponen gaji/i });
      fireEvent.click(tombolSimpan);

      // Confirm
      const tombolKonfirmasi = await screen.findByRole('button', {
        name: /ya, simpan perubahan/i,
      });
      fireEvent.click(tombolKonfirmasi);

      // Error message appears
      expect(await screen.findByRole('alert', { name: '' })).toBeTruthy();
      expect(screen.getByText(/galat server internal saat simpan/i)).toBeTruthy();

      // Form state NOT lost (TJ Kesehatan still has Aktifkan button)
      expect(
        screen.getAllByRole('button', { name: /aktifkan tj kesehatan/i }).length,
      ).toBeGreaterThan(0);
    });

    it('hanya baca ketika pengguna tidak memiliki izin bolehAturKomponen', async () => {
      setupFetch({ bolehAturKomponen: false });
      renderLayar();

      const elemenKesehatan = await screen.findAllByText('TJ Kesehatan');
      expect(elemenKesehatan.length).toBeGreaterThan(0);

      // Explanatory sentence for read-only
      expect(
        screen.getByText(/hanya admin hris yang dapat mengubah aturan komponen gaji/i),
      ).toBeTruthy();

      // Checkboxes are disabled
      const chkCuti = screen.getAllByRole('checkbox', {
        name: /dibayar saat cuti untuk tj kesehatan/i,
      })[0]!;
      expect(chkCuti).toBeDisabled();

      // Tambah komponen button is absent
      expect(screen.queryByRole('button', { name: /tambah komponen/i })).toBeNull();

      // Simpan button is absent
      expect(screen.queryByRole('button', { name: /simpan komponen gaji/i })).toBeNull();
    });
  });

  describe('form utama PayrollPengaturan', () => {
    it('simpan form utama tidak mengirim komponenGaji dalam muatan', async () => {
      const f = setupFetch({ lingkup: 'semua' });
      renderLayar();

      const tombolUbah = await screen.findAllByRole('button', { name: /ubah/i });
      expect(tombolUbah.length).toBeGreaterThan(0);
      fireEvent.click(tombolUbah[0]!);

      const tombolSimpan = await screen.findByRole('button', { name: /simpan setelan/i });
      fireEvent.click(tombolSimpan);

      await waitFor(() => {
        const putCall = f.mock.calls.find(
          ([url, init]) => String(url).includes('/hris/payroll/pengaturan') && init?.method === 'PUT',
        );
        expect(putCall).toBeTruthy();
        const payload = JSON.parse(String(putCall![1]?.body)) as Record<string, unknown>;
        expect(payload).not.toHaveProperty('komponenGaji');
      });

      expect(await screen.findByText(/tersimpan/i)).toBeTruthy();
    });
  });
});

