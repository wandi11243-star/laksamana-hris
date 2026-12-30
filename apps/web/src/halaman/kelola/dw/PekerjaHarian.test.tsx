import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { hariIniWib } from '../../../lib/tanggal-wib';
import { PekerjaHarian } from './PekerjaHarian';
import { daftarDwPalsu } from './daftar-palsu';

// Requests and assignments of DW: keterangan rule, overlap handling,
// attendance/replace gate, what a head must not see.

const HARI = hariIniWib();
const pekerja = (id: string, nama: string, divisi: string, extra = {}) => ({
  id, nama, gender: '', area: '', divisi, posisi: divisi === 'bar' ? 'Bar Helper' : 'Kitchen Helper', skill: '', status: 'AKTIF',
  dibuatAt: 1, terakhirKerja: '', kerjaBulanIni: 2, hp: '0812-1112-223', bank: '', bayarJenis: 'BANK', bayarBank: '', bayarNomor: '', bayarNama: '', catatan: '', ...extra,
});
const ajuan = (id: string, dwId: string, divisi: string, extra = {}) => ({
  id, dwId, tgl: HARI, m: '10:00', s: '18:00', divisi, posisi: divisi === 'bar' ? 'Bar Helper' : 'Kitchen Helper', catatan: '',
  status: 'DISETUJUI', dibuatAt: 1, dibuatOleh: 'Kepala', hadir: '', hadirNota: '', putusNota: '', permintaanId: '', ...extra,
});
const dasar = {
  setting: { tarif: { 'Bar Helper': 100000, 'Kitchen Helper': 90000 }, jamDasar: 6, tambahanPanjang: 20000, jam: [{ n: 'Pagi', m: '10:00', s: '18:00' }] },
  pekerja: [pekerja('DW1', 'Rina', 'bar'), pekerja('DW2', 'Sari', 'kitchen'), pekerja('DW3', 'Tono', 'bar')],
  permintaan: [{
    id: 'PM1', divisi: 'bar', tgl: '2099-01-02', m: '16:00', s: '23:00', posisi: 'Bar Helper', jumlah: 2, catatan: 'event', status: 'MENUNGGU',
    dibuatAt: 1, dibuatOleh: 'Kepala Bar', putusNota: '', usulan: [],
  }],
  ajuan: [
    ajuan('AJ1', 'DW1', 'bar', { hadir: 'HADIR', catatan: 'tambahan' }),
    ajuan('AJ2', 'DW2', 'kitchen'),
    ajuan('AJ3', 'DW3', 'bar', { hadir: 'ALFA', permintaanId: 'PM1', m: '16:00', s: '23:00' }),
  ],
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
    const daftar = daftarDwPalsu(u, overview, init?.method);
    if (daftar) return daftar;
    if (init?.method && init.method !== 'GET') return tulis ? tulis(u, JSON.parse(String(init.body ?? '{}'))) : json({ saved: true });
    return galat('x', 'x', 500);
  }) as never;
}

function tampil(tab = '') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[`/kelola/dw${tab}`]}>
      <Lokasi />
      <QueryClientProvider client={qc}>
        <PenyediaAuth><PekerjaHarian /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function Lokasi() {
  const lokasi = useLocation();
  return <span data-testid="query-url">{lokasi.search}</span>;
}

function kirimanKe(akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1]?.method ?? 'GET') !== 'GET' && String(c[0]).includes(akhir));
}
function bodyKe(akhir: string, i = 0) {
  return JSON.parse(String(kirimanKe(akhir)[i]![1].body));
}
const barisNama = (nama: string) => screen.getByRole('link', { name: nama }).closest('tr') as HTMLElement;
async function pilihMenu(nama: string, butir: string) {
  fireEvent.click(screen.getByRole('button', { name: nama }));
  fireEvent.click(await screen.findByRole('menuitem', { name: butir }));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Header: kalender, hari, ringkasan', () => {
  it('menampilkan kalender bulanan dan chip ringkasan; chip biaya hanya untuk HRD', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('group', { name: /Kalender/ });
    expect((await screen.findAllByRole('button', { name: /, \d+ shift$/ })).length).toBeGreaterThan(7);
    expect(screen.getByRole('button', { name: 'Bulan sebelumnya' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bulan berikutnya' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ke hari ini' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Menunggu 0$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Disetujui 3$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Hadir 1$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Alfa 1$/ })).toBeInTheDocument();
    expect(screen.getByText(/Est\. biaya Rp/)).toBeInTheDocument();
  });

  it('kepala divisi tidak melihat Est. biaya, Minta DW, atau Tambah shift, hanya tautan ke Permintaan tenaga', async () => {
    pasang(kepalaBar);
    tampil();
    await screen.findByRole('group', { name: /Kalender/ });
    expect(screen.queryByText(/Est\. biaya/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Minta DW/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tambah shift/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Permintaan tenaga' }).getAttribute('href')).toBe('/permintaan-tenaga');
  });

  it('deep link ke tab khusus HRD kembali ke hari untuk kepala divisi', async () => {
    pasang(kepalaBar);
    tampil('?tab=dadakan');
    await screen.findByRole('group', { name: /Kalender/ });
    expect(screen.queryByRole('button', { name: /Perlu disahkan/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Hari ini' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('pindah bulan memuat rentang bulan berikutnya', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('group', { name: /Kalender/ });
    const sebelumnya = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).includes('/dw/overview')).length;
    fireEvent.click(screen.getByRole('button', { name: 'Bulan berikutnya' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => String(c[0]).includes('/dw/overview')).length).toBeGreaterThan(sebelumnya));
    expect(screen.getByRole('button', { name: 'Ke hari ini' })).not.toBeDisabled();
  });

  it('pemilih kalender mempertahankan tanggal terpilih dan membatasi hitungan pada rentang yang dimuat', async () => {
    pasang(hrd);
    tampil('?tgl=2026-10-12');
    await screen.findByRole('group', { name: 'Kalender Oktober 2026' });
    expect(screen.getByRole('button', { name: /Senin, 12 Oktober 2026/ })).toHaveAttribute('aria-pressed', 'true');
    await screen.findAllByRole('button', { name: /shift$/ });
    expect(screen.getByRole('button', { name: /Selasa, 13 Oktober 2026, 0 shift/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Senin, 28 September 2026/ })).toHaveAttribute('aria-label', expect.not.stringContaining('shift'));
    expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some((c) => String(c[0]).includes('from=2026-10-01&to=2026-10-31'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ke hari ini' }));
    const labelHariIni = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${HARI}T00:00:00Z`));
    expect(screen.getByRole('button', { name: new RegExp(labelHariIni) })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Tambah shift memakai tanggal yang sedang dipilih di kalender', async () => {
    pasang(hrd);
    tampil();
    const hariLain = (await screen.findAllByRole('button', { name: /, \d+ shift$/ })).find((b) => b.getAttribute('aria-pressed') === 'false')!;
    fireEvent.click(hariLain);
    const url = new URLSearchParams(screen.getByTestId('query-url').textContent ?? '');
    fireEvent.click(screen.getByRole('button', { name: 'Tambah shift' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah shift' });
    expect(url.get('tgl')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dialog.querySelector<HTMLInputElement>('input[type=date]')!.value).toBe(url.get('tgl'));
  });

  it('memperbarui deep link tanggal tanpa menghapus tab yang sedang terbuka', async () => {
    pasang(hrd);
    tampil('?tab=penugasan&tgl=2026-10-12');
    await screen.findByRole('group', { name: 'Kalender Oktober 2026' });
    fireEvent.click(screen.getByRole('button', { name: /Selasa, 13 Oktober 2026/ }));
    await waitFor(() => expect(screen.getByTestId('query-url')).toHaveTextContent('tab=penugasan&tgl=2026-10-13'));
  });

  it('chip menyaring baris: Alfa hanya menyisakan yang tidak hadir, klik lagi melepas', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('link', { name: 'Rina' });
    fireEvent.click(screen.getByRole('button', { name: /^Alfa 1$/ }));
    expect(screen.getByRole('button', { name: /^Alfa 1$/ })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Rina' })).toBeNull());
    expect(await screen.findByRole('link', { name: 'Tono' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Hadir 1$/ }));
    expect(await screen.findByRole('link', { name: 'Rina' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Tono' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /^Hadir 1$/ }));
    expect(await screen.findByRole('link', { name: 'Sari' })).toBeInTheDocument();
  });
});

describe('Hari ini: tabel padat', () => {
  it('dikelompokkan per tanggal dan per permintaan dengan hitungan terisi', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('link', { name: 'Tono' });
    expect(screen.getByText('Bar 16:00 · 1/2 terisi')).toBeInTheDocument();
    expect(screen.getByText('Bar · diajukan langsung')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader', { name: /Daily Worker/ })).toHaveLength(1);
  });

  it('H/T/A inline: satu ketukan mengirim attendance, ketukan pada yang menyala mengosongkan', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('link', { name: 'Rina' });
    fireEvent.click(within(barisNama('Sari')).getByRole('button', { name: 'Telat, Sari' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ2/attendance')).toHaveLength(1));
    expect(bodyKe('/dw/assignments/AJ2/attendance')).toEqual({ hadir: 'TELAT', nota: '' });
    expect(within(barisNama('Rina')).getByRole('button', { name: 'Hadir, Rina' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(barisNama('Rina')).getByRole('button', { name: 'Hadir, Rina' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ1/attendance')).toHaveLength(1));
    expect(bodyKe('/dw/assignments/AJ1/attendance')).toEqual({ hadir: '', nota: '' });
  });

  it('kepala divisi hanya melihat divisinya, H/T/A aktif, WhatsApp 62, tanpa kolom biaya', async () => {
    pasang(kepalaBar);
    tampil();
    await screen.findByRole('link', { name: 'Rina' });
    expect(screen.queryByRole('link', { name: 'Sari' })).toBeNull();
    expect(within(barisNama('Rina')).getByRole('button', { name: 'Telat, Rina' })).toBeEnabled();
    expect(within(barisNama('Rina')).getByRole('link', { name: 'WhatsApp Rina' }).getAttribute('href')).toContain('https://wa.me/628121112223?text=');
    expect(screen.queryByRole('columnheader', { name: 'Biaya' })).toBeNull();
    expect(screen.queryByText(/Rp\s?\d/)).toBeNull();
  });

  it('detail dibuka dari baris: keterangan dan diajukan oleh tidak jadi baris sendiri', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('link', { name: 'Rina' });
    expect(screen.queryByText('tambahan')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Detail Rina' }));
    expect(await screen.findByText('tambahan')).toBeInTheDocument();
    expect(screen.getByText('Diajukan oleh')).toBeInTheDocument();
  });

  it('Ganti orang lewat menu ⋯ menawarkan DW divisi dan posisi yang sama dan menampilkan pesan API', async () => {
    pasang(hrd, () => galat('rejected', 'Tono sudah punya shift yang bentrok.', 422));
    tampil();
    await screen.findByRole('link', { name: 'Rina' });
    await pilihMenu('Aksi Rina', 'Ganti orang');
    const dialog = await screen.findByRole('dialog', { name: 'Ganti orang' });
    const pilihan = within(dialog).getByLabelText('Pengganti');
    expect(within(pilihan).queryByRole('option', { name: 'Sari' })).toBeNull();
    fireEvent.change(pilihan, { target: { value: 'DW3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ganti orang' }));
    expect(await within(dialog).findByText('Tono sudah punya shift yang bentrok.')).toBeInTheDocument();
    expect(bodyKe('/dw/assignments/AJ1/replace')).toEqual({ dwBaru: 'DW3', nota: '' });
  });

  it('catatan kehadiran lewat sheet dari menu', async () => {
    pasang(hrd);
    tampil();
    await screen.findByRole('link', { name: 'Rina' });
    await pilihMenu('Aksi Sari', 'Kehadiran dan catatan');
    const dialog = await screen.findByRole('dialog', { name: 'Kehadiran di lokasi' });
    fireEvent.change(within(dialog).getByLabelText(/Kehadiran/), { target: { value: 'ALFA' } });
    fireEvent.change(within(dialog).getByLabelText(/Catatan/), { target: { value: 'sakit' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan kehadiran' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ2/attendance')).toHaveLength(1));
    expect(bodyKe('/dw/assignments/AJ2/attendance')).toEqual({ hadir: 'ALFA', nota: 'sakit' });
  });
});

describe('Penugasan', () => {
  it('HRD menyetujui baris menunggu langsung di baris dan mengembalikan yang disetujui lewat menu', async () => {
    pasang({ ...hrd, ajuan: [ajuan('AJ1', 'DW1', 'bar', { status: 'MENUNGGU' }), ajuan('AJ2', 'DW2', 'kitchen')] });
    tampil('?tab=penugasan');
    await screen.findByRole('link', { name: 'Rina' });
    fireEvent.click(within(barisNama('Rina')).getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ1/decision')).toHaveLength(1));
    expect(bodyKe('/dw/assignments/AJ1/decision')).toEqual({ status: 'DISETUJUI', nota: '' });
    await pilihMenu('Aksi Sari', 'Kembalikan ke antrean');
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ2/decision')).toHaveLength(1));
    expect(bodyKe('/dw/assignments/AJ2/decision')).toEqual({ status: 'MENUNGGU', nota: '' });
  });

  it('menolak baris menunggu wajib catatan', async () => {
    pasang({ ...hrd, ajuan: [ajuan('AJ1', 'DW1', 'bar', { status: 'MENUNGGU' })] });
    tampil('?tab=penugasan');
    await screen.findByRole('link', { name: 'Rina' });
    await pilihMenu('Aksi Rina', 'Tolak');
    const dialog = await screen.findByRole('dialog', { name: 'Tolak penugasan' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak' }));
    expect(await within(dialog).findByText('Isi catatannya dulu.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Catatan/), { target: { value: 'tidak perlu' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJ1/decision')).toHaveLength(1));
    expect(bodyKe('/dw/assignments/AJ1/decision')).toEqual({ status: 'DITOLAK', nota: 'tidak perlu' });
  });

  it('cari nama menyaring tabel', async () => {
    pasang(hrd);
    tampil('?tab=penugasan');
    await screen.findByRole('link', { name: 'Rina' });
    fireEvent.change(screen.getByPlaceholderText('Cari nama DW'), { target: { value: 'sar' } });
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Rina' })).toBeNull());
    expect(screen.getByRole('link', { name: 'Sari' })).toBeInTheDocument();
  });

  it('ajuan bentrok (409): konflik ditampilkan dulu, timpa hanya setelah ditekan', async () => {
    let n = 0;
    pasang(hrd, (_u, body) => {
      n += 1;
      return body.timpa ? json({ saved: true }) : galat('overlap', 'Shift bertindih', 409, { saved: false, bentrok: { nama: 'Rina', tgl: '2099-01-03', divisi: 'bar', m: '10:00', s: '18:00', status: 'DISETUJUI' } });
    });
    tampil('?tab=penugasan');
    fireEvent.click(await screen.findByRole('button', { name: /^Tambah shift/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Daily worker'), { target: { value: 'DW1' } });
    fireEvent.change(within(dialog).getByLabelText('Tanggal'), { target: { value: '2099-01-03' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah shift' }));
    expect(await within(dialog).findByText('Jam bertabrakan dengan shift lain')).toBeInTheDocument();
    expect(n).toBe(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ganti shift lama' }));
    await waitFor(() => expect(n).toBe(2));
    expect(bodyKe('/dw/assignments', 1)).toMatchObject({ dwId: 'DW1', timpa: true });
  });
});

describe('Tambah shift (HRD)', () => {
  it('shift jauh di depan langsung disetujui oleh HRD yang menambahkannya', async () => {
    pasang(hrd, (u) => (u.endsWith('/dw/assignments') ? json({ saved: true, row: { id: 'AJBARU' } }) : json({ saved: true })));
    tampil('?tab=penugasan');
    fireEvent.click(await screen.findByRole('button', { name: /^Tambah shift/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Daily worker'), { target: { value: 'DW1' } });
    fireEvent.change(within(dialog).getByLabelText('Tanggal'), { target: { value: '2099-06-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah shift' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJBARU/decision')).toHaveLength(1));
    expect(bodyKe('/dw/assignments', 0)).toMatchObject({ dwId: 'DW1', tgl: '2099-06-01' });
    expect(bodyKe('/dw/assignments/AJBARU/decision')).toMatchObject({ status: 'DISETUJUI' });
    expect(await screen.findByText(/Rina dijadwalkan/)).toBeInTheDocument();
  });

  it('HRD bisa menambah shift di tanggal yang sudah lewat', async () => {
    pasang(hrd, (u) => (u.endsWith('/dw/assignments') ? json({ saved: true, row: { id: 'AJBARU' } }) : json({ saved: true })));
    tampil('?tab=penugasan');
    fireEvent.click(await screen.findByRole('button', { name: /^Tambah shift/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Daily worker'), { target: { value: 'DW1' } });
    fireEvent.change(within(dialog).getByLabelText('Tanggal'), { target: { value: '2020-01-01' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah shift' }));
    await waitFor(() => expect(kirimanKe('/dw/assignments/AJBARU/decision')).toHaveLength(1));
    expect(bodyKe('/dw/assignments', 0)).toMatchObject({ dwId: 'DW1', tgl: '2020-01-01' });
  });

  it('tombol + di sel kosong lembar mingguan membuka sheet dengan orang dan tanggalnya', async () => {
    pasang({ ...hrd, ajuan: [] });
    tampil('?tab=orang');
    fireEvent.click(await screen.findByRole('button', { name: 'Lembar mingguan' }));
    const plus = (await screen.findAllByRole('button', { name: /^Tambah shift Rina / }))[0]!;
    fireEvent.click(plus);
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText('Daily worker') as HTMLSelectElement).value).toBe('DW1');
    expect((within(dialog).getByLabelText('Tanggal') as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('kepala divisi tidak melihat tombol + di lembar mingguan', async () => {
    pasang({ ...kepalaBar, ajuan: [] });
    tampil('?tab=orang');
    fireEvent.click(await screen.findByRole('button', { name: 'Lembar mingguan' }));
    await screen.findByRole('table', { name: 'Lembar mingguan' });
    expect(screen.queryByRole('button', { name: /^Tambah shift Rina / })).toBeNull();
  });
});

describe('Permintaan', () => {
  it('tabel menampilkan terisi, status berwarna, dan Tunjuk orang; kandidat bentrok dimatikan', async () => {
    const data = { ...hrd, pekerja: [...dasar.pekerja, pekerja('DW4', 'Mina', 'bar')], ajuan: [...dasar.ajuan, ajuan('AJ9', 'DW1', 'bar', { tgl: '2099-01-02', m: '15:00', s: '20:00' })] };
    pasang(data, () => json({ masuk: 1, tertahan: [{ nama: 'Tono' }] }));
    tampil('?tab=permintaan');
    expect(await screen.findByText('1/2')).toBeInTheDocument();
    expect(screen.getAllByText('Menunggu HR').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Tunjuk orang' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Bentrok dengan shift 15:00–20:00/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Mina/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Tugaskan/ }));
    await waitFor(() => expect(kirimanKe('/dw/requests/PM1/assign')).toHaveLength(1));
    expect(bodyKe('/dw/requests/PM1/assign')).toEqual({ dwIds: ['DW4'] });
    expect(within(dialog).queryByRole('checkbox', { name: /Tono/ })).toBeNull();
    expect(await screen.findByText(/1 ditugaskan, 1 tertahan bentrok: Tono/)).toBeInTheDocument();
  });

  it('kepala divisi: tanpa Tunjuk orang dan tanpa biaya, tetapi bisa Ubah dan Batalkan permintaan sendiri', async () => {
    pasang(kepalaBar);
    tampil('?tab=permintaan');
    await screen.findByText('1/2');
    expect(screen.queryByRole('button', { name: 'Tunjuk orang' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Aksi permintaan/ }));
    expect(await screen.findByRole('menuitem', { name: 'Ubah' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Batalkan' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Tolak' })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Detail' }));
    expect(await screen.findByText('event')).toBeInTheDocument();
    expect(screen.queryByText(/Perkiraan biaya/)).toBeNull();
  });

  it('HRD menolak permintaan lewat menu dengan catatan wajib', async () => {
    pasang(hrd);
    tampil('?tab=permintaan');
    await screen.findByText('1/2');
    fireEvent.click(screen.getByRole('button', { name: /^Aksi permintaan/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Tolak' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak' }));
    expect(await within(dialog).findByText('Isi catatannya dulu.')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Catatan/), { target: { value: 'kuota penuh' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tolak' }));
    await waitFor(() => expect(kirimanKe('/dw/requests/PM1/decision')).toHaveLength(1));
    expect(bodyKe('/dw/requests/PM1/decision')).toEqual({ status: 'DITOLAK', nota: 'kuota penuh' });
  });

  it('HRD: form Minta DW, jumlah di luar 1 sampai 30 ditolak dan perkiraan biaya tampil', async () => {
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
});

describe('Orang DW', () => {
  it('daftar DW menaut ke profil, dengan Tambah DW hanya untuk HRD', async () => {
    pasang(hrd);
    tampil('?tab=orang');
    expect(await screen.findByRole('link', { name: 'Rina' })).toHaveAttribute('href', '/kelola/karyawan/dw/DW1');
    expect(screen.getByRole('button', { name: /Tambah DW/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Orang DW \(3\)/ })).toBeInTheDocument();
    cleanup();
    pasang(kepalaBar);
    tampil('?tab=orang');
    await screen.findByRole('link', { name: 'Rina' });
    expect(screen.queryByRole('button', { name: /Tambah DW/ })).toBeNull();
  });

  it('lembar mingguan: matriks nama x hari dengan shift pada harinya dan sel kosong untuk yang bebas', async () => {
    pasang(hrd);
    tampil('?tab=orang');
    await screen.findByRole('link', { name: 'Rina' });
    fireEvent.click(screen.getByRole('button', { name: 'Lembar mingguan' }));
    const lembar = await screen.findByRole('table', { name: 'Lembar mingguan' });
    const barisRina = within(lembar).getByRole('link', { name: 'Rina' }).closest('tr') as HTMLElement;
    expect(within(barisRina).getByText('10:00–18:00')).toBeInTheDocument();
    // Empty days are a dot when past (nothing to add) and a + for HRD from today on.
    expect(within(barisRina).queryAllByLabelText('Kosong').length + within(barisRina).queryAllByRole('button', { name: /^Tambah shift Rina / }).length).toBe(6);
    expect(within(lembar).getAllByRole('columnheader')).toHaveLength(8);
  });
});
