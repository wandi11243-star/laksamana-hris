import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { PenyediaAuth } from '../../../lib/auth';
import { ImporTalenta } from './ImporTalenta';

// Talenta import sheet: a real .xlsx goes in, the preview matches people by
// email then name, and Simpan sends one PATCH per person with only ticked fields.

const KEPALA = ['Full Name', 'Email', 'Birth Date', 'Gender', 'Residential Address', 'Join Date', 'Approval Line'];

const dasar = {
  aktif: true, tim: '', divisi: null, divisi_impor: null, jabatan: null, jabatan_impor: null, atasan_user_id: null, shift_bawaan: null,
  atasan: null, status_kerja: 'KONTRAK', akhir_percobaan: null, akhir_kontrak: null, tanggal_keluar: null, alasan_keluar: null,
  catatan_keluar: null, berubah: 5, nik: null, kontak_darurat_nama: null, kontak_darurat_hp: null, no_hp: '', tanggal_gabung: null,
};
const budi = { ...dasar, user_id: 'u2', nama: 'Budi Contoh', email: 'budi@contoh.test', jenis_kelamin: null, tanggal_lahir: null, alamat: null };
const sari = { ...dasar, user_id: 'u3', nama: 'Sari Contoh', email: 'sari@contoh.test', jenis_kelamin: 'P', tanggal_lahir: '1990-01-01', alamat: 'Jl. Lama 1', berubah: 9 };

function berkas(baris: unknown[][]): File {
  const buku = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(buku, XLSX.utils.aoa_to_sheet([KEPALA, ...baris]), 'Worksheet');
  const isi = XLSX.write(buku, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const file = new File([isi], 'Employee_contoh.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  // jsdom's File has no arrayBuffer() in every version.
  Object.defineProperty(file, 'arrayBuffer', { value: async () => isi });
  return file;
}

function pasang(patch: (url: string, body: Record<string, unknown>) => Response = () => new Response(JSON.stringify({ data: {} }), { status: 200 })) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if ((init?.method ?? 'GET') === 'PATCH') return patch(u, JSON.parse(String(init?.body)));
    if (u.includes('/hris/kelola/karyawan')) return new Response(JSON.stringify({ data: [budi, sari] }), { status: 200 });
    return new Response(JSON.stringify({ error: { code: 'x', message: 'x' } }), { status: 500 });
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const selesai = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <ImporTalenta terbuka tutup={() => undefined} selesai={selesai} />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
  return { selesai };
}

async function unggah(baris: unknown[][]) {
  const input = await screen.findByLabelText('Berkas Talenta');
  fireEvent.change(input, { target: { files: [berkas(baris)] } });
}

function patches() {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => c[1]?.method === 'PATCH');
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ImporTalenta', () => {
  it('menampilkan pratinjau, mencentang isian kosong, dan menyimpan hanya yang dicentang', async () => {
    pasang();
    const { selesai } = tampil();
    await unggah([
      ['Budi Contoh', 'budi@contoh.test', '1999-05-19', 'Male', 'Jl. Baru 2', '', ''],
      ['Sari Contoh', 'sari@contoh.test', '1990-01-01', 'Female', 'Jl. Baru 9', '', ''],
      ['Orang Lain', 'lain@contoh.test', '2000-01-01', 'Male', '', '', ''],
    ]);

    expect(await screen.findByText(/3 baris, 2 cocok dengan karyawan, 2 punya isian untuk diperbarui, 1 tidak dicocokkan/)).toBeTruthy();
    const lahir = screen.getByRole('checkbox', { name: 'Budi Contoh: Tanggal lahir' }) as HTMLInputElement;
    const alamatSari = screen.getByRole('checkbox', { name: 'Sari Contoh: Alamat' }) as HTMLInputElement;
    expect(lahir.checked).toBe(true);
    // Sari already has an address, so the new one is offered unticked.
    expect(alamatSari.checked).toBe(false);
    expect(screen.getByText('Beda')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Simpan 3 isian \(1 orang\)/ }));
    expect(await screen.findByText('1 orang diperbarui.')).toBeTruthy();

    expect(patches()).toHaveLength(1);
    expect(String(patches()[0]![0])).toMatch(/\/hris\/kelola\/karyawan\/u2$/);
    expect(JSON.parse(String(patches()[0]![1].body))).toEqual({
      berubah: 5, catatan: 'Impor dari Talenta', tanggal_lahir: '1999-05-19', jenis_kelamin: 'L', alamat: 'Jl. Baru 2',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Selesai' }));
    expect(selesai).toHaveBeenCalled();
  });

  it('mengikutkan isian yang berbeda hanya setelah dicentang', async () => {
    pasang();
    tampil();
    await unggah([['Sari Contoh', 'sari@contoh.test', '1990-01-01', 'Female', 'Jl. Baru 9', '', '']]);

    const simpan = await screen.findByRole('button', { name: 'Simpan' });
    expect((simpan as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Sari Contoh: Alamat' }));
    fireEvent.click(await screen.findByRole('button', { name: /Simpan 1 isian \(1 orang\)/ }));
    await screen.findByText('1 orang diperbarui.');
    expect(JSON.parse(String(patches()[0]![1].body))).toMatchObject({ berubah: 9, alamat: 'Jl. Baru 9' });
  });

  it('melaporkan orang yang gagal disimpan tanpa menghentikan yang lain', async () => {
    pasang((u) => (u.endsWith('/u2')
      ? new Response(JSON.stringify({ error: { code: 'validation_failed', message: 'NIK sudah dipakai karyawan lain.' } }), { status: 422 })
      : new Response(JSON.stringify({ data: {} }), { status: 200 })));
    tampil();
    await unggah([
      ['Budi Contoh', 'budi@contoh.test', '1999-05-19', '', '', '', ''],
      ['Sari Contoh', 'sari@contoh.test', '1990-01-01', 'Female', 'Jl. Lama 1', '2024-03-01', ''],
    ]);

    fireEvent.click(await screen.findByRole('button', { name: /Simpan 2 isian \(2 orang\)/ }));
    expect(await screen.findByText('1 orang diperbarui, 1 gagal.')).toBeTruthy();
    expect(screen.getByText('Budi Contoh')).toBeTruthy();
    await waitFor(() => expect(patches()).toHaveLength(2));
  });

  it('menyertakan data pribadi tambahan bila server mendukung dan menyebutkannya bila tidak', async () => {
    const dukung = { ...budi, tempat_lahir: null, agama: null, status_nikah: null, golongan_darah: null, alamat_ktp: null, bpjs_tk: null, bpjs_kes: null };
    global.fetch = vi.fn(async (_url: string, init?: RequestInit) => (
      init?.method === 'PATCH'
        ? new Response(JSON.stringify({ data: {} }), { status: 200 })
        : new Response(JSON.stringify({ data: [dukung] }), { status: 200 })
    )) as never;
    tampil();
    const buku = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(buku, XLSX.utils.aoa_to_sheet([
      ['Full Name', 'Email', 'Religion', 'Marital Status', 'Blood Type', 'Birth Place'],
      ['Budi Contoh', 'budi@contoh.test', 'Christian', 'Married', 'B', 'Medan'],
    ]), 'Worksheet');
    const isi = XLSX.write(buku, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([isi], 'Employee_contoh.xlsx');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => isi });
    fireEvent.change(await screen.findByLabelText('Berkas Talenta'), { target: { files: [file] } });

    expect(await screen.findByText(/tempat lahir, agama, status nikah, golongan darah, alamat KTP, dan nomor BPJS/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /Simpan 4 isian \(1 orang\)/ }));
    await screen.findByText('1 orang diperbarui.');
    expect(JSON.parse(String(patches()[0]![1].body))).toEqual({
      berubah: 5, catatan: 'Impor dari Talenta', tempat_lahir: 'Medan', agama: 'KRISTEN', status_nikah: 'KAWIN', golongan_darah: 'B',
    });
  });

  it('memberi tahu bila server belum menyiapkan kolom data pribadi tambahan', async () => {
    pasang();
    tampil();
    await unggah([['Budi Contoh', 'budi@contoh.test', '1999-05-19', '', '', '', '']]);
    expect(await screen.findByText(/belum menyiapkan kolom data pribadi tambahan/)).toBeTruthy();
  });

  it('menolak berkas yang bukan ekspor Talenta', async () => {
    pasang();
    tampil();
    const buku = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(buku, XLSX.utils.aoa_to_sheet([['Tanggal', 'Jumlah'], ['1', '2']]), 'Lain');
    const isi = XLSX.write(buku, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const file = new File([isi], 'lain.xlsx');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => isi });
    fireEvent.change(await screen.findByLabelText('Berkas Talenta'), { target: { files: [file] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/Full Name/);
    expect(patches()).toHaveLength(0);
  });
});
