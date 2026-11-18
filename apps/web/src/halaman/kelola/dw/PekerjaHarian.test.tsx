import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { PekerjaHarian } from './PekerjaHarian';

// Requests and assignments of DW: keterangan rule, overlap handling,
// attendance/replace gate, what a head must not see.

const pekerja = (id: string, nama: string, divisi: string, extra = {}) => ({
  id, nama, gender: '', area: '', divisi, posisi: divisi === 'bar' ? 'Bar Helper' : 'Kitchen Helper', skill: '', status: 'AKTIF',
  dibuatAt: 1, terakhirKerja: '', kerjaBulanIni: 0, hp: '0812-1112-223', bank: '', bayarJenis: 'BANK', bayarBank: '', bayarNomor: '', bayarNama: '', catatan: '', ...extra,
});
const ajuan = (id: string, dwId: string, divisi: string, extra = {}) => ({
  id, dwId, tgl: '2099-01-03', m: '10:00', s: '18:00', divisi, posisi: divisi === 'bar' ? 'Bar Helper' : 'Kitchen Helper', catatan: '',
  status: 'DISETUJUI', dibuatAt: 1, dibuatOleh: 'Kepala', hadir: '', hadirNota: '', putusNota: '', permintaanId: '', ...extra,
});
const dasar = {
  setting: { tarif: { 'Bar Helper': 100000, 'Kitchen Helper': 90000 }, jamDasar: 6, tambahanPanjang: 20000, jam: [{ n: 'Pagi', m: '10:00', s: '18:00' }] },
  pekerja: [pekerja('DW1', 'Rina', 'bar'), pekerja('DW2', 'Sari', 'kitchen'), pekerja('DW3', 'Tono', 'bar')],
  permintaan: [{
    id: 'PM1', divisi: 'bar', tgl: '2099-01-02', m: '16:00', s: '23:00', posisi: 'Bar Helper', jumlah: 2, catatan: 'event', status: 'MENUNGGU',
    dibuatAt: 1, dibuatOleh: 'Kepala Bar', putusNota: '', usulan: [],
  }],
  ajuan: [ajuan('AJ1', 'DW1', 'bar'), ajuan('AJ2', 'DW2', 'kitchen')],
};
const hrd = { ...dasar, peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HR', divisi: [] } };
const kepalaBar = { ...dasar, peran: { hrd: 0, head: 1, lihat: 1, admin: 0, nama: 'Kepala Bar', divisi: ['bar'] } };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}
function galat(code: string, message: string, status: number, details?: unknown): Response {
  return new Response(JSON.stringify({ error: { code, message, details } }), { status });
}

function pasang(overview: unknown, tulis?: (url: string, body: Record<string, unknown>) => Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/dw/overview')) return json(overview);
    if (init?.method && init.method !== 'GET') return tulis ? tulis(u, JSON.parse(String(init.body ?? '{}'))) : json({ saved: true });
    return galat('x', 'x', 500);
  }) as never;
}

function tampil(tab = '') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[`/kelola/dw${tab}`]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><PekerjaHarian /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function kirimanKe(akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1]?.method ?? 'GET') !== 'GET' && String(c[0]).includes(akhir));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Permintaan DW', () => {
  it('kepala divisi tidak punya tombol Minta DW atau Ajukan DW di sini, hanya tautan ke Permintaan tenaga', async () => {
    pasang(kepalaBar);
    tampil();
    await screen.findByText(/event/);
    expect(screen.queryByRole('button', { name: /Minta DW/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ajukan DW/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Permintaan tenaga' }).getAttribute('href')).toBe('/permintaan-tenaga');
  });

  it('HRD boleh mengirim tanpa keterangan dan melihat perkiraan biaya; jumlah di luar 1 sampai 30 ditolak', async () => {
    pasang(hrd);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Minta DW/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Perkiraan biaya Rp120\.000/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Butuh berapa orang'), { target: { value: '31' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirim permintaan' }));
    expect(await within(dialog).findByText('Jumlah orang harus antara 1 dan 30')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Butuh berapa orang'), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kirim permintaan' }));
    await waitFor(() => expect(kirimanKe('/dw/requests')).toHaveLength(1));
  });

  it('kepala divisi tidak melihat angka biaya dan tidak bisa menunjuk atau menolak', async () => {
    pasang(kepalaBar);
    tampil();
    await screen.findByText(/event/);
    expect(screen.queryByText(/Perkiraan biaya/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tunjuk orang' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tolak' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ubah' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Batalkan' })).toBeInTheDocument();
  });

  it('HRD menunjuk orang: kandidat bentrok dimatikan dan pesan tertahan ditampilkan', async () => {
    const data = { ...hrd, ajuan: [...dasar.ajuan, ajuan('AJ9', 'DW3', 'bar', { tgl: '2099-01-02', m: '15:00', s: '20:00' })] };
    pasang(data, () => json({ masuk: 1, tertahan: [{ nama: 'Tono' }] }));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tunjuk orang' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Bentrok dengan shift 15:00–20:00/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Rina/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Tugaskan/ }));
    await waitFor(() => expect(kirimanKe('/dw/requests/PM1/assign')).toHaveLength(1));
    expect(JSON.parse(String(kirimanKe('/dw/requests/PM1/assign')[0]![1].body))).toEqual({ dwIds: ['DW1'] });
    expect(await screen.findByText(/1 ditugaskan, 1 tertahan bentrok: Tono/)).toBeInTheDocument();
  });

  it('menolak permintaan wajib catatan', async () => {
    pasang(hrd);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak' }));
    expect(await within(dialog).findByText('Isi catatannya dulu.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Catatan/), { target: { value: 'kuota penuh' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak' }));
    await waitFor(() => expect(kirimanKe('/dw/requests/PM1/decision')).toHaveLength(1));
    expect(JSON.parse(String(kirimanKe('/dw/requests/PM1/decision')[0]![1].body))).toEqual({ status: 'DITOLAK', nota: 'kuota penuh' });
  });
});

describe('Penugasan DW', () => {
  it('kepala divisi hanya melihat penugasan divisinya, dengan kehadiran, ganti orang, dan WhatsApp 62', async () => {
    pasang(kepalaBar);
    tampil('?tab=penugasan');
    const daftar = await screen.findByRole('list', { name: 'Daftar penugasan' });
    const barBar = within(daftar).getAllByRole('listitem').find((li) => within(li).queryByText('Rina'))!;
    // A head sees only their own division's rows, so the Kitchen shift is not even listed.
    expect(within(daftar).queryByText('Sari')).toBeNull();
    expect(within(barBar).getByRole('button', { name: 'Kehadiran' })).toBeInTheDocument();
    expect(within(barBar).getByRole('button', { name: 'Ganti orang' })).toBeInTheDocument();
    expect(within(barBar).getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toContain('https://wa.me/628121112223?text=');
    expect(screen.queryByText(/Perkiraan biaya/)).toBeNull();
  });

  it('mencatat kehadiran lewat POST attendance', async () => {
    pasang(hrd);
    tampil('?tab=penugasan');
    const daftar = await screen.findByRole('list', { name: 'Daftar penugasan' });
    const baris = within(daftar).getAllByRole('listitem').find((li) => within(li).queryByText('Rina'))!;
    fireEvent.click(within(baris).getByRole('button', { name: 'Kehadiran' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Kehadiran/), { target: { value: 'ALFA' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kehadiran' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ1/attendance')).toHaveLength(1));
    expect(JSON.parse(String(kirimanKe('/dw/assignments/AJ1/attendance')[0]![1].body))).toEqual({ hadir: 'ALFA', nota: '' });
  });

  it('ganti orang menawarkan DW divisi dan posisi yang sama, dan menampilkan pesan API bila ditolak', async () => {
    pasang(hrd, () => galat('rejected', 'Tono sudah punya shift yang bentrok.', 422));
    tampil('?tab=penugasan');
    const daftar = await screen.findByRole('list', { name: 'Daftar penugasan' });
    const baris = within(daftar).getAllByRole('listitem').find((li) => within(li).queryByText('Rina'))!;
    fireEvent.click(within(baris).getByRole('button', { name: 'Ganti orang' }));
    const dialog = await screen.findByRole('dialog');
    const pilihan = within(dialog).getByLabelText('Pengganti');
    expect(within(pilihan).queryByRole('option', { name: 'Sari' })).toBeNull();
    fireEvent.change(pilihan, { target: { value: 'DW3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ganti orang' }));
    expect(await within(dialog).findByText('Tono sudah punya shift yang bentrok.')).toBeInTheDocument();
    expect(JSON.parse(String(kirimanKe('/dw/assignments/AJ1/replace')[0]![1].body))).toEqual({ dwBaru: 'DW3', nota: '' });
  });

  it('ajuan bentrok (409): konflik ditampilkan dulu, timpa hanya setelah ditekan', async () => {
    let n = 0;
    pasang(hrd, (_u, body) => {
      n += 1;
      return body.timpa ? json({ saved: true }) : galat('overlap', 'Shift bertindih', 409, { saved: false, bentrok: { nama: 'Rina', tgl: '2099-01-03', divisi: 'bar', m: '10:00', s: '18:00', status: 'DISETUJUI' } });
    });
    tampil('?tab=penugasan');
    fireEvent.click(await screen.findByRole('button', { name: /Ajukan DW/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Daily worker'), { target: { value: 'DW1' } });
    fireEvent.change(within(dialog).getByLabelText('Tanggal'), { target: { value: '2099-01-03' } });
    fireEvent.change(within(dialog).getByLabelText(/Keterangan/), { target: { value: 'tambah orang' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ajukan' }));
    expect(await within(dialog).findByText('Jam bertabrakan dengan shift lain')).toBeInTheDocument();
    expect(within(dialog).getByText(/Rina sudah punya shift/)).toBeInTheDocument();
    expect(n).toBe(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ganti shift lama' }));
    await waitFor(() => expect(n).toBe(2));
    expect(JSON.parse(String(kirimanKe('/dw/assignments')[1]![1].body))).toMatchObject({ dwId: 'DW1', timpa: true });
  });

  it('HRD menyetujui ajuan menunggu dan mengembalikan yang disetujui ke antrean', async () => {
    pasang({ ...hrd, ajuan: [ajuan('AJ1', 'DW1', 'bar', { status: 'MENUNGGU' }), ajuan('AJ2', 'DW2', 'kitchen')] });
    tampil('?tab=penugasan');
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ1/decision')).toHaveLength(1));
    expect(JSON.parse(String(kirimanKe('/dw/assignments/AJ1/decision')[0]![1].body))).toEqual({ status: 'DISETUJUI', nota: '' });
    fireEvent.click(await screen.findByRole('button', { name: 'Kembalikan ke antrean' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ2/decision')).toHaveLength(1));
    expect(JSON.parse(String(kirimanKe('/dw/assignments/AJ2/decision')[0]![1].body))).toEqual({ status: 'MENUNGGU', nota: '' });
  });
});
