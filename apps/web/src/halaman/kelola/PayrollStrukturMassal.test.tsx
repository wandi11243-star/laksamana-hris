import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollStrukturMassal } from './PayrollStrukturMassal';
import { halamanPalsu } from '../../lib/halaman-palsu';
import { PenyediaAuth } from '../../lib/auth';

vi.mock('../../komponen/SaklarNominal', async () => import('../../komponen/saklar-nominal-terbuka'));

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

function tampil(
  pengaturanOver: Record<string, unknown> = {},
  opsi: { gagalSimpan?: boolean } = {},
) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST' && u.includes('/struktur/massal')) {
      if (opsi.gagalSimpan) {
        return new Response(
          JSON.stringify({
            error: { code: 'server_error', message: 'Gagal menyimpan struktur gaji' },
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
      const body = JSON.parse(String(init.body));
      return json({ tersimpan: Array.isArray(body?.baris) ? body.baris.length : 1 });
    }
    if (u.includes('/struktur/massal')) {
      const karyawan = [
        { user_id: 'u1', nama: 'Ayu', divisi: { nama: 'Bar' }, jabatan: null },
        { user_id: 'u2', nama: 'Budi', divisi: null, jabatan: null },
      ];
      const struktur = [
        {
          user_id: 'u1',
          pokok: 3000000,
          tunjangan: [
            { nama: 'Jabatan Lama', nominal: 500000, kena_pajak: false, kena_bpjs: true },
            { kode: 'kerajinan', nama: 'TJ Kerajinan', nominal: 100000, kena_pajak: true, kena_bpjs: true },
            { kode: 'kesehatan', nama: 'TJ Kesehatan', nominal: 250000, kena_pajak: true, kena_bpjs: false },
            { kode: 'makan', nama: 'Uang makan', nominal: 0, tarif_harian: 20000, kena_pajak: false, kena_bpjs: false },
          ],
          bank_nama: 'BRI',
          bank_no: '99',
          npwp: '12.345',
          ptkp: 'TK/1',
          probation: false,
        },
      ];
      const semua = karyawan.map((k) => ({ karyawan: k, struktur: struktur.find((s) => s.user_id === k.user_id) ?? null }));
      const kosong = semua.filter((b) => !b.struktur);
      const p = new URL(u, 'http://uji').searchParams;
      const cocok = (p.has('belum') ? kosong : semua).filter((b) => b.karyawan.nama.toLowerCase().includes((p.get('q') ?? '').toLowerCase()));
      return halamanPalsu(u, cocok, { semua: semua.length, belum: kosong.length });
    }
    return json({
      versi: 1,
      bankUtama: 'BCA',
      daftarBank: ['BCA', 'BRI'],
      komponenGaji: [
        { kode: 'kesehatan', nama: 'TJ Kesehatan', aktif: true, dibayar_saat: ['cuti'] },
        { kode: 'kerajinan', nama: 'TJ Kerajinan', aktif: false, dibayar_saat: [] },
      ],
      ...pengaturanOver,
    });
  });
  global.fetch = f as never;
  localStorage.setItem('hris_token', 'tes');
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PenyediaAuth>
          <PayrollStrukturMassal />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PayrollStrukturMassal', () => {
  it('menandai yang belum diisi dan memuat angka yang sudah ada sesuai katalog aktif', async () => {
    tampil();
    expect(await screen.findByText('Belum diisi')).toBeTruthy();
    expect(screen.getByLabelText('Gaji pokok Ayu')).toHaveValue('3.000.000');
    expect(screen.getByLabelText('TJ Kesehatan Ayu')).toHaveValue('250.000');
    expect(screen.getByLabelText('Uang makan per hari Ayu')).toHaveValue('20.000');
    // Komponen nonaktif tidak ada kolomnya
    expect(screen.queryByLabelText('TJ Kerajinan Ayu')).toBeNull();
    // Baris lama tanpa kode tidak ada kolomnya
    expect(screen.queryByLabelText('Jabatan Lama Ayu')).toBeNull();
    expect(screen.getByText(/1 dari 2 karyawan aktif/)).toBeTruthy();
  });

  it('hanya mengirim baris yang diubah dan menjaga tunjangan tersembunyi utuh lewat satu panggilan massal', async () => {
    const f = tampil();
    await screen.findByLabelText('Gaji pokok Ayu');
    fireEvent.change(screen.getByLabelText('Gaji pokok Ayu'), { target: { value: '3500000' } });
    fireEvent.change(screen.getByLabelText('TJ Kesehatan Ayu'), { target: { value: '300000' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan 1 karyawan/ }));
    expect(await screen.findByRole('status')).toHaveTextContent(/tersimpan/);

    const posts = f.mock.calls.filter(([u, i]) => i?.method === 'POST' && String(u).includes('/struktur/massal'));
    expect(posts).toHaveLength(1);
    const [url, init] = posts[0]!;
    expect(String(url)).toContain('/hris/payroll/struktur/massal');
    const body = JSON.parse(String(init?.body));
    expect(body.baris).toHaveLength(1);
    const barisAyu = body.baris[0];
    expect(barisAyu).toMatchObject({
      user_id: 'u1',
      pokok: 3500000,
      bank_nama: 'BRI',
      bank_no: '99',
    });

    // Baris lama tanpa kode tetap terkirim utuh
    const barisLama = barisAyu.tunjangan.find((t: Record<string, unknown>) => t.nama === 'Jabatan Lama');
    expect(barisLama).toMatchObject({ nama: 'Jabatan Lama', nominal: 500000, kena_pajak: false, kena_bpjs: true });
    expect(barisLama.kode).toBeUndefined();

    // Komponen nonaktif tetap terkirim utuh
    const barisNonaktif = barisAyu.tunjangan.find((t: Record<string, unknown>) => t.kode === 'kerajinan');
    expect(barisNonaktif).toMatchObject({ kode: 'kerajinan', nama: 'TJ Kerajinan', nominal: 100000, kena_pajak: true, kena_bpjs: true });

    // Komponen aktif terupdate
    const barisAktif = barisAyu.tunjangan.find((t: Record<string, unknown>) => t.kode === 'kesehatan');
    expect(barisAktif).toMatchObject({ kode: 'kesehatan', nama: 'TJ Kesehatan', nominal: 300000, kena_pajak: true, kena_bpjs: false });

    // Uang makan tetap terkirim
    const barisMakan = barisAyu.tunjangan.find((t: Record<string, unknown>) => t.kode === 'makan');
    expect(barisMakan).toMatchObject({ kode: 'makan', nominal: 0, tarif_harian: 20000 });
  });

  it('sel kosong tarif makan berarti tarif_harian null (tarif divisi) dan sel 0 mengirim 0', async () => {
    const f = tampil();
    await screen.findByLabelText('Uang makan per hari Ayu');
    // Kosongkan tarif makan
    fireEvent.change(screen.getByLabelText('Uang makan per hari Ayu'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan 1 karyawan/ }));
    await waitFor(() => expect(f.mock.calls.some(([u, i]) => i?.method === 'POST' && String(u).includes('/struktur/massal'))).toBe(true));

    const postKosong = f.mock.calls.find(([u, i]) => i?.method === 'POST' && String(u).includes('/struktur/massal'))!;
    const bodyKosong = JSON.parse(String(postKosong[1]?.body));
    const makanKosong = bodyKosong.baris[0].tunjangan.find((t: Record<string, unknown>) => t.kode === 'makan');
    expect(makanKosong.tarif_harian).toBeUndefined();

    // Sekarang coba diisi 0
    cleanup();
    vi.clearAllMocks();
    const f2 = tampil();
    await screen.findByLabelText('Uang makan per hari Ayu');
    fireEvent.change(screen.getByLabelText('Uang makan per hari Ayu'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan 1 karyawan/ }));
    await waitFor(() => expect(f2.mock.calls.some(([u, i]) => i?.method === 'POST' && String(u).includes('/struktur/massal'))).toBe(true));

    const postNol = f2.mock.calls.find(([u, i]) => i?.method === 'POST' && String(u).includes('/struktur/massal'))!;
    const bodyNol = JSON.parse(String(postNol[1]?.body));
    const makanNol = bodyNol.baris[0].tunjangan.find((t: Record<string, unknown>) => t.kode === 'makan');
    expect(makanNol.tarif_harian).toBe(0);
  });

  it('gagal menampilkan galat tanpa mengklaim tersimpan sebagian', async () => {
    tampil({}, { gagalSimpan: true });
    await screen.findByLabelText('Gaji pokok Ayu');
    fireEvent.change(screen.getByLabelText('Gaji pokok Ayu'), { target: { value: '3500000' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan 1 karyawan/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Gagal menyimpan struktur gaji/);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('menyaring yang belum diisi', async () => {
    tampil();
    await screen.findByLabelText('Gaji pokok Ayu');
    fireEvent.click(screen.getByRole('checkbox', { name: /belum diisi/i }));
    await waitFor(() => expect(screen.queryByLabelText('Gaji pokok Ayu')).toBeNull());
    expect(screen.getByLabelText('Gaji pokok Budi')).toBeTruthy();
  });
});
