import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../lib/auth';
import { hariIniWib } from '../lib/tanggal-wib';
import { PermintaanTenaga } from './PermintaanTenaga';

// Permintaan tenaga for a head: the "Butuh untuk apa?" choice, DW requests
// beside recruitment ones, and today's DW shifts. Heads never see money here.

const HARI = hariIniWib();
const pekerja = (id: string, nama: string, divisi: string) => ({
  id, nama, gender: '', area: '', divisi, posisi: divisi === 'bar' ? 'Bar Helper' : 'Kitchen Helper', skill: '', status: 'AKTIF',
  dibuatAt: 1, terakhirKerja: '', kerjaBulanIni: 0, hp: '0812-1112-223', bank: 'BCA', bayarJenis: 'BANK', bayarBank: 'BCA', bayarNomor: '99887766', bayarNama: '', catatan: '',
});
const ajuan = (id: string, dwId: string, divisi: string, extra = {}) => ({
  id, dwId, tgl: HARI, m: '10:00', s: '18:00', divisi, posisi: divisi === 'bar' ? 'Bar Helper' : 'Kitchen Helper', catatan: '', status: 'DISETUJUI',
  dibuatAt: 1, dibuatOleh: 'Kepala Bar', hadir: '', hadirNota: '', putusNota: '', permintaanId: '', ...extra,
});
const permintaan = (id: string, status: string, extra = {}) => ({
  id, divisi: 'bar', tgl: '2099-01-02', m: '16:00', s: '23:00', posisi: 'Bar Helper', jumlah: 2, catatan: 'event', status,
  dibuatAt: 1, dibuatOleh: 'Kepala Bar', putusNota: '', usulan: [], ...extra,
});
const dwKepala = {
  setting: { tarif: { 'Bar Helper': 100000 }, jamDasar: 6, tambahanPanjang: 20000, jam: [{ n: 'Pagi', m: '10:00', s: '18:00' }] },
  pekerja: [pekerja('DW1', 'Rina', 'bar'), pekerja('DW2', 'Sari', 'kitchen'), pekerja('DW3', 'Tono', 'bar')],
  permintaan: [
    permintaan('PM1', 'MENUNGGU'),
    permintaan('PM2', 'DISETUJUI', { tgl: '2099-01-03' }),
    permintaan('PM3', 'DITOLAK', { tgl: '2099-01-04', putusNota: 'kuota penuh' }),
    permintaan('PM9', 'MENUNGGU', { divisi: 'kitchen', dibuatOleh: 'Kepala Kitchen' }),
  ],
  ajuan: [
    ajuan('AJ1', 'DW1', 'bar'), ajuan('AJ2', 'DW2', 'kitchen'),
    ajuan('AJ3', 'DW3', 'bar', { tgl: '2099-01-03', permintaanId: 'PM2' }),
  ],
  peran: { hrd: 0, head: 1, lihat: 1, admin: 0, nama: 'Kepala Bar', divisi: ['bar'] },
};
const rekrutmen = [{
  id: 'R1', divisi: 'd1', divisi_nama: 'Bar', lowongan_status: null, posisi: 'Barista', jumlah: 1, jenis: 'TAMBAHAN', jenis_kerja: 'KARYAWAN',
  alasan: 'ramai', dibutuhkan_tgl: null, kualifikasi: '', status: 'MENUNGGU_HR', pemohon_id: 'u1', jumlah_final: null, alasan_ubah: '', berubah: 1,
}];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasang({ dw = dwKepala as unknown, lingkup = 'divisi', tulis }: { dw?: unknown; lingkup?: string; tulis?: Response } = {}) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup, bolehSetujuRekrutmen: false, siapa: { id: 'u1', nama: 'Kepala Bar' }, perhatian: [] });
    if (u.includes('/dw/overview')) {
      return dw ? json(dw) : new Response(JSON.stringify({ error: { code: 'module_not_granted', message: 'x' } }), { status: 403 });
    }
    if (init?.method && init.method !== 'GET') return tulis ?? json({ saved: true });
    if (u.endsWith('/hris/permintaan/divisi')) return json([{ id: 'd1', nama: 'Bar' }]);
    if (u.endsWith('/hris/permintaan')) return lingkup === 'divisi' ? json(rekrutmen) : new Response(JSON.stringify({ error: { code: 'forbidden', message: 'x' } }), { status: 403 });
    return new Response(JSON.stringify({ error: { code: 'x', message: 'x' } }), { status: 500 });
  }) as never;
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/permintaan-tenaga']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Routes>
            <Route path="/" element={<p>Beranda kru.</p>} />
            <Route path="/permintaan-tenaga" element={<PermintaanTenaga />} />
          </Routes>
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function kiriman(akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1]?.method ?? 'GET') !== 'GET' && String(c[0]).includes(akhir));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Minta tambahan orang: pilihan jenis', () => {
  it('dengan akses DW lebih dulu bertanya "Butuh untuk apa?"', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Minta tambahan orang/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Butuh untuk apa?' });
    expect(within(dialog).getByRole('button', { name: /DW untuk shift/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Orang baru \(rekrutmen\)/ })).toBeInTheDocument();
  });

  it('tanpa akses DW langsung ke form rekrutmen, tanpa pertanyaan dan tanpa bagian DW', async () => {
    pasang({ dw: null });
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Minta tambahan orang/ }));
    expect(await screen.findByRole('dialog', { name: 'Minta tambahan orang' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Butuh untuk apa?' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'DW hari ini' })).toBeNull();
    expect(screen.queryByText('DW')).toBeNull();
  });

  it('pilihan Orang baru membuka form rekrutmen dengan catatan yang mengarah ke "DW untuk shift"', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Minta tambahan orang/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Orang baru \(rekrutmen\)/ }));
    const form = await screen.findByRole('dialog', { name: 'Minta tambahan orang' });
    fireEvent.click(within(form).getByText('Pekerja Harian'));
    expect(within(form).getByText(/pilih "DW untuk shift"/)).toBeInTheDocument();
    expect(within(form).queryByText(/modul Daily Worker/)).toBeNull();
  });

  it('form rekrutmen mengirim level jabatan dan penanda mendesak', async () => {
    pasang({ dw: null });
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Minta tambahan orang/ }));
    const form = await screen.findByRole('dialog', { name: 'Minta tambahan orang' });
    fireEvent.change(within(form).getByLabelText('Posisi'), { target: { value: 'Store Manager' } });
    fireEvent.change(within(form).getByLabelText(/Level jabatan/), { target: { value: 'MANAGER' } });
    fireEvent.click(within(form).getByRole('checkbox', { name: /Mendesak/ }));
    fireEvent.change(within(form).getByLabelText('Ceritakan alasannya'), { target: { value: 'Outlet baru buka' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Kirim ke HR' }));
    await waitFor(() => expect(kiriman('/hris/permintaan')).toHaveLength(1));
    expect(JSON.parse(String(kiriman('/hris/permintaan')[0]![1].body))).toMatchObject({
      posisi: 'Store Manager',
      level: 'MANAGER',
      mendesak: true,
    });
  });

  it('pilihan DW untuk shift: keterangan, tanggal lewat, dan jumlah divalidasi, lalu POST /dw/requests', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Minta tambahan orang/ }));
    fireEvent.click(await screen.findByRole('button', { name: /DW untuk shift/ }));
    const form = await screen.findByRole('dialog', { name: 'Minta DW' });
    const kirim = () => fireEvent.click(within(form).getByRole('button', { name: 'Kirim permintaan' }));
    kirim();
    expect(await within(form).findByText('Isi dulu keterangannya.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText(/Keterangan/), { target: { value: 'ada event' } });
    fireEvent.change(within(form).getByLabelText('Tanggal'), { target: { value: '2000-01-01' } });
    kirim();
    expect(await within(form).findByText('Tanggal ini sudah lewat dan tidak bisa diajukan lagi.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Tanggal'), { target: { value: '2099-02-01' } });
    fireEvent.change(within(form).getByLabelText('Butuh berapa orang'), { target: { value: '0' } });
    kirim();
    expect(await within(form).findByText('Jumlah orang harus antara 1 dan 30')).toBeInTheDocument();
    expect(kiriman('/dw/requests')).toHaveLength(0);
    fireEvent.change(within(form).getByLabelText('Butuh berapa orang'), { target: { value: '3' } });
    kirim();
    await waitFor(() => expect(kiriman('/dw/requests')).toHaveLength(1));
    expect(JSON.parse(String(kiriman('/dw/requests')[0]![1].body))).toMatchObject({ divisi: 'bar', tgl: '2099-02-01', jumlah: 3, catatan: 'ada event' });
    expect(within(form).queryByText(/Perkiraan biaya/)).toBeNull();
  });
});

describe('Permintaan saya, gabungan', () => {
  it('menandai Rekrutmen dan DW, dan menulis status DW: ditunjuk, ditolak dengan alasan, menunggu', async () => {
    pasang();
    tampil();
    expect(await screen.findByText('Barista')).toBeInTheDocument();
    expect(screen.getByText('Rekrutmen')).toBeInTheDocument();
    expect(screen.getAllByText('DW').length).toBe(3);
    expect(screen.getByText('Ditunjuk: Tono')).toBeInTheDocument();
    expect(screen.getByText(/kuota penuh/)).toBeInTheDocument();
    expect(screen.getByText(/Menunggu HRD menunjuk orang/)).toBeInTheDocument();
    // Another division's request is not the head's.
    expect(screen.queryByText(/Kitchen Helper/)).toBeNull();
  });

  it('permintaan DW yang menunggu bisa diubah dan dibatalkan lewat decision BATAL', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    const form = await screen.findByRole('dialog', { name: 'Ubah permintaan DW' });
    expect((within(form).getByLabelText('Butuh berapa orang') as HTMLInputElement).value).toBe('2');
    fireEvent.click(within(form).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ubah permintaan DW' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Batalkan' }));
    const sheet = await screen.findByRole('dialog', { name: 'Batalkan permintaan DW' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Batalkan permintaan' }));
    await waitFor(() => expect(kiriman('/dw/requests/PM1/decision')).toHaveLength(1));
    expect(JSON.parse(String(kiriman('/dw/requests/PM1/decision')[0]![1].body))).toEqual({ status: 'BATAL', nota: '' });
  });
});

describe('DW hari ini', () => {
  it('hanya shift disetujui hari ini di divisi kepala, tanpa uang; Hadir/Telat/Alfa membuka catatan kehadiran', async () => {
    pasang();
    tampil();
    const kartu = await screen.findByRole('region', { name: 'DW hari ini' });
    expect(within(kartu).getByText('Rina')).toBeInTheDocument();
    expect(within(kartu).queryByText('Sari')).toBeNull();
    expect(within(kartu).queryByText('Tono')).toBeNull();
    expect(screen.queryByText(/Rp\s?\d/)).toBeNull();
    expect(screen.queryByText(/99887766/)).toBeNull();
    expect(within(kartu).getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toContain('https://wa.me/628121112223?text=');
    fireEvent.click(within(kartu).getByRole('button', { name: 'Telat' }));
    const sheet = await screen.findByRole('dialog', { name: 'Kehadiran di lokasi' });
    expect((within(sheet).getByLabelText(/Kehadiran/) as HTMLSelectElement).value).toBe('TELAT');
    fireEvent.change(within(sheet).getByLabelText(/Catatan/), { target: { value: 'macet' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Simpan kehadiran' }));
    await waitFor(() => expect(kiriman('/dw/assignments/AJ1/attendance')).toHaveLength(1));
    expect(JSON.parse(String(kiriman('/dw/assignments/AJ1/attendance')[0]![1].body))).toEqual({ hadir: 'TELAT', nota: 'macet' });
  });

  it('Ganti orang menawarkan DW divisi dan posisi yang sama', async () => {
    pasang();
    tampil();
    const kartu = await screen.findByRole('region', { name: 'DW hari ini' });
    fireEvent.click(within(kartu).getByRole('button', { name: 'Ganti orang' }));
    const sheet = await screen.findByRole('dialog', { name: 'Ganti orang' });
    const pilihan = within(sheet).getByLabelText('Pengganti');
    expect(within(pilihan).getByRole('option', { name: 'Tono' })).toBeInTheDocument();
    expect(within(pilihan).queryByRole('option', { name: 'Sari' })).toBeNull();
  });

  it('tanpa shift hari ini kartunya tidak muncul', async () => {
    pasang({ dw: { ...dwKepala, ajuan: [] } });
    tampil();
    await screen.findByText('Barista');
    expect(screen.queryByRole('region', { name: 'DW hari ini' })).toBeNull();
  });
});

describe('Kepala DW yang lingkup HRIS-nya bukan divisi', () => {
  it('tetap mendapat halaman dengan bagian DW saja, tanpa dialihkan dan tanpa galat rekrutmen', async () => {
    pasang({ lingkup: 'sendiri' });
    tampil();
    expect(await screen.findByRole('region', { name: 'DW hari ini' })).toBeInTheDocument();
    expect(screen.queryByText('Beranda kru.')).toBeNull();
    expect(screen.queryByText('Barista')).toBeNull();
    expect(screen.queryByText('Permintaan belum bisa dimuat.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Minta tambahan orang/ }));
    expect(await screen.findByRole('dialog', { name: 'Minta DW' })).toBeInTheDocument();
  });

  it('tanpa akses DW dan bukan kepala divisi dialihkan ke beranda', async () => {
    pasang({ dw: null, lingkup: 'sendiri' });
    tampil();
    expect(await screen.findByText('Beranda kru.')).toBeInTheDocument();
  });
});
