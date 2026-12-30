import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { ProfilKaryawan } from './ProfilKaryawan';
import { DaftarKaryawan } from './DaftarKaryawan';
import { direktoriPalsu } from './direktori-palsu';
import { hariIniWib } from './kontrak';
import { hariSesudah } from './kontrak-berkas';

// F13: Kontrak and Dokumen tabs, the read-only Pekerjaan fields once contract
// rows exist, and the contract filter / badge on the employee list.

function tambahHari(n: number): string {
  const d = new Date(`${hariIniWib()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const akhirAktif = tambahHari(5);
const berkas = { nama: 'kontrak-pkwt.pdf', mime: 'application/pdf', ukuran: 240_000, url: '/api/v1/hris/kelola/kontrak/k2/berkas' };

const detail = {
  user_id: 'u1', nama: 'Kru A', aktif: true, tim: '',
  divisi: { id: 3, kode: 'BAR', nama: 'Divisi Bar', jenis: 'shift' }, divisi_impor: null,
  jabatan: { id: 7, nama: 'Bartender', level: 'Pelaksana', level_urutan: 3 }, jabatan_impor: null,
  atasan_user_id: null, atasan: null, shift_bawaan: null, status_kerja: 'KONTRAK',
  tanggal_gabung: '2025-08-01', akhir_percobaan: null, akhir_kontrak: akhirAktif,
  tanggal_keluar: null, alasan_keluar: null, catatan_keluar: null, berubah: 5,
  nik: '3174000000000001', jenis_kelamin: 'L', tanggal_lahir: '1995-05-05',
  alamat: 'Jl. Mawar 1', kontak_darurat_nama: 'Ibu', kontak_darurat_hp: '0812000',
  no_hp: '0812001', email: 'kru@example.com', bawahan: [], riwayat: [],
};

function kontrak(lebih: Record<string, unknown>) {
  return {
    id: 'k2', sumber: 'kontrak', jenis: 'PKWT', mulai: '2025-11-01', akhir: akhirAktif, sisa_hari: 5, status: 'AKTIF',
    keputusan: null, diputus_at: null, berkas, dibatalkan_at: null, catatan: 'Perpanjangan pertama', ...lebih,
  };
}
const percobaan = kontrak({
  id: 'k1', jenis: 'PROBATION', mulai: '2025-08-01', akhir: '2025-10-31', sisa_hari: -380, status: 'SELESAI',
  keputusan: 'DIPERPANJANG', berkas: null, catatan: null,
});
const metaAman = { aktif_id: 'k2', pkwt_total_hari: 1500, pkwt_mendekati_batas: false, pkwt_lewat_batas: false };

const dokumenKtp = {
  id: 'd1', user_id: 'u1', kategori: 'KTP', judul: 'KTP elektronik', berlaku_sampai: tambahHari(10), sisa_hari: 10,
  catatan: null, berkas: { nama: 'ktp.jpg', mime: 'image/jpeg', ukuran: 90_000, url: '/api/v1/hris/kelola/dokumen/d1/berkas' },
  diunggah_oleh: 'HR', created_at: '2026-11-01T00:00:00Z',
};
const dokumenNpwp = { ...dokumenKtp, id: 'd2', kategori: 'NPWP', judul: 'NPWP pribadi', berlaku_sampai: tambahHari(-3), sisa_hari: -3 };
const dokumenIjazah = { ...dokumenKtp, id: 'd3', kategori: 'IJAZAH', judul: 'Ijazah SMA', berlaku_sampai: null, sisa_hari: null };

interface Opsi {
  lingkup?: string;
  kontrak?: unknown[];
  meta?: unknown;
  dokumen?: unknown[];
  patchDetail?: () => Response;
}

function json(data: unknown, status = 200, meta?: unknown): Response {
  return new Response(JSON.stringify(meta ? { data, meta } : { data }), { status });
}

function pasangMock(opsi: Opsi = {}) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    const m = init?.method ?? 'GET';
    if (u.endsWith('/hris/me/today')) return json({ lingkup: opsi.lingkup ?? 'semua', perhatian: [] });
    if (u.includes('/karyawan/u1/kontrak')) {
      return m === 'POST' ? json({ ...kontrak({ id: 'k3' }), peringatan: ['Kontrak PKWT melewati 12 bulan.'] }, 201)
        : json(opsi.kontrak ?? [], 200, opsi.meta ?? metaAman);
    }
    if (u.includes('/kelola/kontrak/') && u.endsWith('/batal')) return json(kontrak({ status: 'DIBATALKAN' }));
    if (u.includes('/kelola/kontrak/')) return json(kontrak({}));
    if (u.includes('/karyawan/u1/dokumen')) return m === 'POST' ? json(dokumenKtp, 201) : json(opsi.dokumen ?? []);
    if (u.includes('/kelola/dokumen/') && m === 'DELETE') return json({});
    if (u.includes('/hris/kelola/karyawan/u1') && m === 'PATCH') return opsi.patchDetail?.() ?? json(detail);
    if (u.includes('/hris/kelola/karyawan/u1')) return json(detail);
    if (u.includes('/hris/kelola/divisi')) return json([detail.divisi]);
    if (u.includes('/hris/kelola/jabatan')) return json({ level: [], jabatan: [{ ...detail.jabatan, aktif: true }] });
    if (u.includes('/hris/kelola/shift')) return json([]);
    if (u.includes('/hris/kelola/struktur')) return json([]);
    if (u.includes('/hris/balances')) return json([]);
    if (u.includes('/hris/faces')) return json([]);
    return json([]);
  }) as never;
}

function Lokasi() {
  const l = useLocation();
  return <output data-testid="lokasi">{l.search}</output>;
}

function tampil(path: string, opsi: Opsi = {}) {
  pasangMock(opsi);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><Lokasi /><Routes><Route path="/kelola/karyawan/:userId" element={<ProfilKaryawan />} /></Routes></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function panggilan(method: string, bagian: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => (c[1]?.method ?? 'GET') === method && String(c[0]).includes(bagian),
  );
}

function berkasUji(nama: string, tipe: string, ukuran = 1000): File {
  const f = new File(['x'], nama, { type: tipe });
  Object.defineProperty(f, 'size', { value: ukuran });
  return f;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Tab Kontrak', () => {
  it('menampilkan kontrak saat ini dan riwayat terbaru dulu', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [kontrak({}), percobaan] });
    const saatIni = await screen.findByRole('region', { name: 'Kontrak saat ini' });
    expect(within(saatIni).getByRole('heading', { name: 'PKWT' })).toBeTruthy();
    expect(within(saatIni).getByText('Berakhir 5 hari lagi')).toBeTruthy();
    expect(within(saatIni).getByText('PKWT 4 th 1 bln dari batas 5 th')).toBeTruthy();
    expect(within(saatIni).getByRole('button', { name: /Lihat berkas kontrak/ })).toBeTruthy();
    const riwayat = screen.getByRole('region', { name: 'Riwayat kontrak' });
    expect(within(riwayat).getByText('Masa percobaan')).toBeTruthy();
    expect(within(riwayat).getByText('Diperpanjang')).toBeTruthy();
  });

  it('memperingatkan saat PKWT mendekati batas 5 tahun', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', {
      kontrak: [kontrak({})], meta: { ...metaAman, pkwt_total_hari: 1800, pkwt_mendekati_batas: true },
    });
    expect((await screen.findByRole('alert')).textContent).toContain('PKWT mendekati batas 5 tahun');
  });

  it('entri dari data profil tampil baca saja dengan petunjuk kontrak pertama', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', {
      kontrak: [kontrak({ id: null, sumber: 'profil', berkas: null, catatan: null })], meta: { ...metaAman, aktif_id: null },
    });
    const saatIni = await screen.findByRole('region', { name: 'Kontrak saat ini' });
    expect(within(saatIni).getByText('Dari data profil')).toBeTruthy();
    expect(within(saatIni).getByText(/Tambah kontrak pertama/)).toBeTruthy();
    expect(within(saatIni).queryByRole('button', { name: 'Ubah' })).toBeNull();
    expect(within(saatIni).queryByRole('button', { name: 'Batalkan kontrak' })).toBeNull();
  });

  it('Perpanjang membuka form PKWT dengan mulai sehari setelah akhir lalu mengirim kontrak', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [kontrak({}), percobaan] });
    fireEvent.click(await screen.findByRole('button', { name: 'Perpanjang' }));
    const dialog = await screen.findByRole('dialog', { name: 'Perpanjang kontrak' });
    expect((within(dialog).getByLabelText('Jenis kontrak') as HTMLSelectElement).value).toBe('PKWT');
    expect((within(dialog).getByLabelText('Mulai') as HTMLInputElement).value).toBe(hariSesudah(akhirAktif));
    fireEvent.change(within(dialog).getByLabelText('Akhir'), { target: { value: tambahHari(370) } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    await waitFor(() => expect(panggilan('POST', '/karyawan/u1/kontrak')).toHaveLength(1));
    const badan = JSON.parse(String(panggilan('POST', '/karyawan/u1/kontrak')[0]?.[1]?.body)) as Record<string, string>;
    expect(badan).toMatchObject({ jenis: 'PKWT', mulai: hariSesudah(akhirAktif), akhir: tambahHari(370) });
    expect(await screen.findByText('Kontrak PKWT melewati 12 bulan.')).toBeTruthy();
  });

  it('Angkat tetap menyembunyikan tanggal akhir dan tidak mengirimnya', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [kontrak({})] });
    fireEvent.click(await screen.findByRole('button', { name: 'Angkat tetap' }));
    const dialog = await screen.findByRole('dialog', { name: 'Angkat tetap' });
    expect((within(dialog).getByLabelText('Jenis kontrak') as HTMLSelectElement).value).toBe('PKWTT');
    expect(within(dialog).queryByLabelText('Akhir')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    await waitFor(() => expect(panggilan('POST', '/karyawan/u1/kontrak')).toHaveLength(1));
    const badan = JSON.parse(String(panggilan('POST', '/karyawan/u1/kontrak')[0]?.[1]?.body)) as Record<string, string>;
    expect(badan.jenis).toBe('PKWTT');
    expect(badan).not.toHaveProperty('akhir');
  });

  it('Akhiri membuka proses keluar dengan alasan Kontrak habis dan tanggal akhir kontrak', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [kontrak({})] });
    fireEvent.click(await screen.findByRole('button', { name: 'Akhiri' }));
    const dialog = await screen.findByRole('dialog', { name: 'Proses keluar' });
    expect((within(dialog).getByLabelText('Alasan') as HTMLSelectElement).value).toBe('KONTRAK_HABIS');
    expect((within(dialog).getByLabelText('Tanggal keluar') as HTMLInputElement).value).toBe(akhirAktif);
  });

  it('kontrak yang masih lama tidak menampilkan tiga keputusan', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [kontrak({ sisa_hari: 120, akhir: tambahHari(120) })] });
    await screen.findByRole('region', { name: 'Kontrak saat ini' });
    expect(screen.queryByRole('button', { name: 'Perpanjang' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Akhiri' })).toBeNull();
  });

  it('pembatalan wajib alasan dan baru dikirim setelah diisi', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [kontrak({})] });
    const saatIni = await screen.findByRole('region', { name: 'Kontrak saat ini' });
    fireEvent.click(within(saatIni).getByRole('button', { name: 'Batalkan kontrak' }));
    const dialog = await screen.findByRole('dialog', { name: 'Batalkan kontrak' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, batalkan kontrak' }));
    expect(await within(dialog).findByText('Isi alasan pembatalan.')).toBeTruthy();
    expect(panggilan('POST', '/batal')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/Alasan pembatalan/), { target: { value: 'Salah input tanggal' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, batalkan kontrak' }));
    await waitFor(() => expect(panggilan('POST', '/kontrak/k2/batal')).toHaveLength(1));
    expect(JSON.parse(String(panggilan('POST', '/batal')[0]?.[1]?.body))).toEqual({ alasan: 'Salah input tanggal' });
  });

  it('menolak berkas bertipe salah atau lebih dari 10 MB sebelum dikirim', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah kontrak' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah kontrak' });
    const isian = within(dialog).getByLabelText(/Berkas kontrak/) as HTMLInputElement;
    fireEvent.change(isian, { target: { files: [berkasUji('catatan.txt', 'text/plain')] } });
    expect(await within(dialog).findByText('Berkas harus PDF, JPEG, atau PNG.')).toBeTruthy();
    fireEvent.change(isian, { target: { files: [berkasUji('scan.pdf', 'application/pdf', 11 * 1024 * 1024)] } });
    expect(await within(dialog).findByText('Berkas terlalu besar. Maksimal 10 MB.')).toBeTruthy();
    expect(panggilan('POST', '/karyawan/u1/kontrak')).toHaveLength(0);
  });

  it('mengunggah berkas sebagai multipart saat membuat kontrak', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { kontrak: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah kontrak' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah kontrak' });
    fireEvent.change(within(dialog).getByLabelText('Mulai'), { target: { value: '2026-12-01' } });
    fireEvent.change(within(dialog).getByLabelText('Akhir'), { target: { value: '2027-11-30' } });
    fireEvent.change(within(dialog).getByLabelText(/Berkas kontrak/), { target: { files: [berkasUji('k.pdf', 'application/pdf')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kontrak' }));
    await waitFor(() => expect(panggilan('POST', '/karyawan/u1/kontrak')).toHaveLength(1));
    const isi = panggilan('POST', '/karyawan/u1/kontrak')[0]?.[1]?.body as FormData;
    expect(isi).toBeInstanceOf(FormData);
    expect(isi.get('jenis')).toBe('PKWT');
    expect((isi.get('berkas') as File).name).toBe('k.pdf');
  });

  it('bukan HR tidak melihat tab Kontrak dan Dokumen dan tidak memuat datanya', async () => {
    tampil('/kelola/karyawan/u1?tab=kontrak', { lingkup: 'divisi' });
    await screen.findByRole('heading', { name: 'Kru A' });
    expect(screen.queryByRole('tab', { name: 'Kontrak' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Dokumen' })).toBeNull();
    expect(panggilan('GET', '/kontrak')).toHaveLength(0);
    expect(panggilan('GET', '/dokumen')).toHaveLength(0);
  });
});

describe('Tab Dokumen', () => {
  it('mengelompokkan per kategori dengan lencana berlaku', async () => {
    tampil('/kelola/karyawan/u1?tab=dokumen', { dokumen: [dokumenIjazah, dokumenNpwp, dokumenKtp] });
    const ktp = await screen.findByRole('region', { name: 'KTP' });
    expect(within(ktp).getByText('Berlaku 10 hari lagi')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'NPWP' })).getByText('Sudah habis 3 hari lalu')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Ijazah' })).getByText('Tanpa batas berlaku')).toBeTruthy();
    const urutan = ['KTP', 'NPWP', 'Ijazah'].map((n) => screen.getByRole('region', { name: n }));
    expect(urutan[0]!.compareDocumentPosition(urutan[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(urutan[1]!.compareDocumentPosition(urutan[2]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keadaan kosong menyebut cara mengisinya', async () => {
    tampil('/kelola/karyawan/u1?tab=dokumen', { dokumen: [] });
    expect(await screen.findByText(/Belum ada dokumen untuk Kru A/)).toBeTruthy();
  });

  it('unggah wajib berkas dan menolak tipe yang salah', async () => {
    tampil('/kelola/karyawan/u1?tab=dokumen', { dokumen: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Unggah dokumen' }));
    const dialog = await screen.findByRole('dialog', { name: 'Unggah dokumen' });
    fireEvent.change(within(dialog).getByLabelText('Judul'), { target: { value: 'KTP elektronik' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unggah' }));
    expect(await within(dialog).findByText('Pilih berkas yang akan diunggah.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/Berkas/), { target: { files: [berkasUji('x.gif', 'image/gif')] } });
    expect(await within(dialog).findByText('Berkas harus PDF, JPEG, atau PNG.')).toBeTruthy();
    expect(panggilan('POST', '/dokumen')).toHaveLength(0);
    fireEvent.change(within(dialog).getByLabelText(/Berkas/), { target: { files: [berkasUji('ktp.jpg', 'image/jpeg')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unggah' }));
    await waitFor(() => expect(panggilan('POST', '/karyawan/u1/dokumen')).toHaveLength(1));
    const isi = panggilan('POST', '/karyawan/u1/dokumen')[0]?.[1]?.body as FormData;
    expect(isi.get('judul')).toBe('KTP elektronik');
    expect(isi.get('kategori')).toBe('KTP');
  });

  it('hapus meminta konfirmasi dulu', async () => {
    tampil('/kelola/karyawan/u1?tab=dokumen', { dokumen: [dokumenKtp] });
    fireEvent.click(await screen.findByRole('button', { name: 'Hapus KTP elektronik' }));
    const dialog = await screen.findByRole('dialog', { name: 'Hapus dokumen?' });
    expect(panggilan('DELETE', '/kelola/dokumen/d1')).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, hapus dokumen' }));
    await waitFor(() => expect(panggilan('DELETE', '/kelola/dokumen/d1')).toHaveLength(1));
  });

  it('mengubah metadata lewat PATCH tanpa mengirim berkas', async () => {
    tampil('/kelola/karyawan/u1?tab=dokumen', { dokumen: [dokumenKtp] });
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah KTP elektronik' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah dokumen' });
    fireEvent.change(within(dialog).getByLabelText('Judul'), { target: { value: 'KTP baru' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(panggilan('PATCH', '/kelola/dokumen/d1')).toHaveLength(1));
    expect(JSON.parse(String(panggilan('PATCH', '/dokumen/d1')[0]?.[1]?.body))).toMatchObject({ judul: 'KTP baru', kategori: 'KTP' });
  });
});

describe('Tab Pekerjaan dengan kontrak', () => {
  it('menampilkan tautan Ubah di tab Kontrak dan tidak mengirim status kerja', async () => {
    tampil('/kelola/karyawan/u1?tab=pekerjaan', { kontrak: [kontrak({})] });
    const tautan = await screen.findByRole('button', { name: 'Ubah di tab Kontrak' });
    expect(tautan).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ubah' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah pekerjaan' });
    expect(within(dialog).queryByLabelText('Status kerja')).toBeNull();
    expect(within(dialog).queryByLabelText('Akhir kontrak')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Tanggal gabung'), { target: { value: '2025-08-02' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(panggilan('PATCH', '/hris/kelola/karyawan/u1')).toHaveLength(1));
    const badan = JSON.parse(String(panggilan('PATCH', '/hris/kelola/karyawan/u1')[0]?.[1]?.body)) as Record<string, unknown>;
    expect(badan).not.toHaveProperty('status_kerja');
    expect(badan).not.toHaveProperty('akhir_kontrak');
    expect(badan).not.toHaveProperty('akhir_percobaan');
    expect(badan.tanggal_gabung).toBe('2025-08-02');
  });

  it('tautan di tab Kontrak berpindah tab', async () => {
    tampil('/kelola/karyawan/u1?tab=pekerjaan', { kontrak: [kontrak({})] });
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah di tab Kontrak' }));
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).toContain('tab=kontrak'));
  });

  it('422 kontrak_dikelola ditampilkan ramah dengan jalan ke tab Kontrak', async () => {
    tampil('/kelola/karyawan/u1?tab=pekerjaan', {
      kontrak: [],
      patchDetail: () => new Response(
        JSON.stringify({ error: { code: 'kontrak_dikelola', message: 'x' } }), { status: 422 }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ubah pekerjaan' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));
    expect(await within(dialog).findByText(/diatur lewat tab Kontrak/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Buka tab Kontrak' }));
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).toContain('tab=kontrak'));
  });

  it('tanpa baris kontrak, bidang status kerja tetap bisa diubah', async () => {
    tampil('/kelola/karyawan/u1?tab=pekerjaan', { kontrak: [kontrak({ id: null, sumber: 'profil' })] });
    await screen.findByRole('heading', { name: 'Pekerjaan' });
    fireEvent.click(screen.getByRole('button', { name: 'Ubah' }));
    expect(await screen.findByLabelText('Status kerja')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ubah di tab Kontrak' })).toBeNull();
  });
});

describe('DaftarKaryawan saring kontrak', () => {
  function tampilDaftar(path: string) {
    const baris = [{
      ...detail, user_id: 'u1', nama: 'Andi', kontrak_sisa_hari: 12,
    }, {
      ...detail, user_id: 'u2', nama: 'Budi', kontrak_sisa_hari: -3,
    }, {
      ...detail, user_id: 'u3', nama: 'Cici', kontrak_sisa_hari: 200,
    }];
    global.fetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/hris/me/today')) return json({ lingkup: 'semua', perhatian: [] });
      if (u.includes('/hris/kelola/direktori')) return direktoriPalsu(u, baris as never);
      if (u.includes('/hris/kelola/karyawan')) return json(baris);
      return json([]);
    }) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter initialEntries={[path]}>
        <QueryClientProvider client={qc}>
          <PenyediaAuth><Lokasi /><Routes><Route path="/kelola/karyawan" element={<DaftarKaryawan />} /></Routes></PenyediaAuth>
        </QueryClientProvider>
      </MemoryRouter>,
    );
  }

  it('meneruskan saring ke API, menampilkan chip, dan bisa dihapus', async () => {
    tampilDaftar('/kelola/karyawan?saring=kontrak');
    expect(await screen.findByText(/Saring: Kontrak/)).toBeTruthy();
    const awal = panggilan('GET', '/hris/kelola/direktori?').map((c) => String(c[0]));
    expect(awal.some((u) => u.includes('saring=kontrak'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Hapus saringan' }));
    await waitFor(() => expect(screen.getByTestId('lokasi').textContent).not.toContain('saring'));
    expect(screen.queryByText(/Saring: Kontrak/)).toBeNull();
    await waitFor(() => {
      const semua = panggilan('GET', '/hris/kelola/direktori?').map((c) => String(c[0]));
      expect(semua.some((u) => !u.includes('saring='))).toBe(true);
    });
  });

  it('saring dokumen memakai label sendiri', async () => {
    tampilDaftar('/kelola/karyawan?saring=dokumen');
    expect(await screen.findByText(/Saring: Dokumen segera habis/)).toBeTruthy();
  });

  it('lencana kontrak muncul untuk 30 hari atau yang sudah lewat saja', async () => {
    tampilDaftar('/kelola/karyawan');
    await screen.findAllByText('Andi');
    expect(screen.getAllByText('Kontrak 12 hari lagi').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Kontrak lewat 3 hari').length).toBeGreaterThan(0);
    expect(screen.queryByText('Kontrak 200 hari lagi')).toBeNull();
  });
});
