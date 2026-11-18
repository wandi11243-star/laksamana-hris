import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { PekerjaHarian } from './PekerjaHarian';

// DW dadakan queue: list and flags, the sahkan sheet modes and validation,
// the tolak note rule, and the server's messages shown inline.

const pekerja = (id: string, nama: string) => ({
  id, nama, gender: '', area: '', divisi: 'bar', posisi: 'Bar Helper', skill: '', status: 'AKTIF', dibuatAt: 1,
  terakhirKerja: '', kerjaBulanIni: 0, hp: '0812', bank: '', bayarJenis: 'BANK', bayarBank: '', bayarNomor: '', bayarNama: '', catatan: '',
});
const overview = {
  setting: { tarif: { 'Bar Helper': 100000, Dishwasher: 80000 }, jamDasar: 6, tambahanPanjang: 20000, jam: [] },
  pekerja: [pekerja('DW1', 'Rina'), pekerja('DW2', 'Sari')],
  permintaan: [],
  ajuan: [],
  peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HR', divisi: [] },
};
const punch = (extra = {}) => ({ id: 'p1', jam: '09:10', status: 'VALID', dalam_area: true, jarak_m: 12, wajah_cocok: true, ...extra });
const rina = {
  key: 'DW1|2026-12-01', dw_id: 'DW1', nama: 'Rina', hp: null, tgl: '2026-12-01', alasan: 'Diminta kepala bar lewat WA',
  masuk: punch({ dalam_area: false, jarak_m: 240 }), pulang: punch({ id: 'p2', jam: '17:00', wajah_cocok: false }), lupa_pulang: false,
  status: 'MENUNGGU', ajuan_id: null, ajuan_hari_itu: [], usulan: { mulai: '09:10', selesai: '17:00' },
};
const sari = {
  ...rina, key: 'DW2|2026-12-01', dw_id: 'DW2', nama: 'Sari', alasan: '', masuk: punch(), pulang: null, lupa_pulang: true,
  ajuan_hari_itu: [{ id: 'AJ9', mulai: '16:00', selesai: '23:00', divisi: 'bar', posisi: 'Bar Helper', status: 'DISETUJUI', hadir: '' }],
  usulan: { mulai: '09:10', selesai: '15:00' },
};
const sariDua = {
  ...sari, key: 'DW2|2026-12-02', tgl: '2026-12-02',
  ajuan_hari_itu: [
    { id: 'AJ1', mulai: '10:00', selesai: '14:00', divisi: 'bar', posisi: 'Bar Helper', status: 'DISETUJUI', hadir: '' },
    { id: 'AJ2', mulai: '16:00', selesai: '23:00', divisi: 'bar', posisi: 'Bar Helper', status: 'DISETUJUI', hadir: '' },
  ],
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}
function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

function pasang(daftar: unknown[], tulis?: (url: string, body: Record<string, unknown>) => Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/dw/overview')) return json(overview);
    if (u.includes('/hris/dw/dadakan?')) return json(daftar);
    if (init?.method && init.method !== 'GET') return tulis ? tulis(u, JSON.parse(String(init.body ?? '{}'))) : json({ ok: true });
    return galat('x', 'x', 500);
  }) as never;
}
function tampil(url = '/kelola/dw?tab=dadakan') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><PekerjaHarian /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
const kiriman = (akhir: string) => (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => (c[1]?.method ?? 'GET') !== 'GET' && String(c[0]).endsWith(akhir));
const badan = (akhir: string) => JSON.parse(String(kiriman(akhir)[0]![1].body));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Antrean DW dadakan', () => {
  it('tab punya lencana jumlah dan baris memuat jam, alasan, tanda, dan penugasan hari itu', async () => {
    pasang([rina, sari]);
    tampil();
    expect(await screen.findByRole('button', { name: 'Perlu disahkan (2)' })).toBeTruthy();
    const kartuRina = (await screen.findByText('Rina')).closest('li') as HTMLElement;
    expect(kartuRina.textContent).toContain('Masuk 09:10 · Pulang 17:00');
    expect(kartuRina.textContent).toContain('Diminta kepala bar lewat WA');
    expect(kartuRina.textContent).toContain('Di luar area (240 m)');
    expect(kartuRina.textContent).toContain('Wajah tidak cocok');
    const kartuSari = screen.getByText('Sari').closest('li') as HTMLElement;
    expect(kartuSari.textContent).toContain('Lupa absen pulang');
    expect(kartuSari.textContent).toContain('Penugasan hari itu: 16:00–23:00 Bar');
  });

  it('filter Semua meminta rentang tanpa tombol aksi untuk yang sudah diputus', async () => {
    pasang([{ ...rina, status: 'DISAHKAN' }]);
    tampil();
    await screen.findByText('Rina');
    expect(screen.queryByRole('button', { name: 'Sahkan Rina' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/ }));
    fireEvent.click(await screen.findByRole('option', { name: /Semua/ }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls.some((c) => String(c[0]).includes('status=SEMUA&dari='))).toBe(true));
  });

  it('kosong: pesan tenang', async () => {
    pasang([]);
    tampil();
    expect(await screen.findByText('Tidak ada DW dadakan yang perlu disahkan.')).toBeTruthy();
  });
});

describe('Sahkan', () => {
  it('tanpa penugasan hari itu: buat baru dengan jam dari usulan dan perkiraan upah', async () => {
    pasang([rina]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Sahkan Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Sahkan DW dadakan' });
    expect(within(dlg).queryByRole('radio', { name: 'Pakai penugasan yang ada' })).toBeNull();
    expect(within(dlg).getByLabelText('Jam mulai')).toHaveValue('09:10');
    expect(within(dlg).getByLabelText('Jam selesai')).toHaveValue('17:00');
    // 7h50 passes jamDasar 6: tarif 100000 + 20000.
    expect(within(dlg).getByRole('status').textContent).toContain('Rp120.000');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Sahkan' }));
    await waitFor(() => expect(kiriman('/hris/dw/dadakan/sahkan')).toHaveLength(1));
    expect(badan('/hris/dw/dadakan/sahkan')).toEqual({ dw_id: 'DW1', tgl: '2026-12-01', divisi: 'bar', posisi: 'Bar Helper', mulai: '09:10', selesai: '17:00' });
  });

  it('tepat satu penugasan: mode pakai terpilih dan terpilih otomatis, kirim ajuan_id', async () => {
    pasang([sari]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Sahkan Sari' }));
    const dlg = await screen.findByRole('dialog', { name: 'Sahkan DW dadakan' });
    expect(within(dlg).getByRole('radio', { name: 'Pakai penugasan yang ada' })).toBeChecked();
    expect(within(dlg).getAllByRole('radio', { name: /16:00–23:00/ })[0]).toBeChecked();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Sahkan' }));
    await waitFor(() => expect(kiriman('/hris/dw/dadakan/sahkan')).toHaveLength(1));
    expect(badan('/hris/dw/dadakan/sahkan')).toEqual({ dw_id: 'DW2', tgl: '2026-12-01', ajuan_id: 'AJ9' });
  });

  it('beberapa penugasan: wajib pilih satu; bisa pindah ke penugasan baru', async () => {
    pasang([sariDua]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Sahkan Sari' }));
    const dlg = await screen.findByRole('dialog', { name: 'Sahkan DW dadakan' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Sahkan' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Pilih penugasannya dulu.');
    expect(kiriman('/hris/dw/dadakan/sahkan')).toHaveLength(0);
    fireEvent.click(within(dlg).getByRole('radio', { name: 'Buat penugasan baru' }));
    expect(within(dlg).getByLabelText('Jam mulai')).toBeTruthy();
  });

  it('penugasan baru: jam kosong ditolak sebelum kirim', async () => {
    pasang([rina]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Sahkan Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Sahkan DW dadakan' });
    fireEvent.change(within(dlg).getByLabelText('Jam selesai'), { target: { value: '' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Sahkan' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Jam mulai dan jam selesai wajib diisi.');
    expect(kiriman('/hris/dw/dadakan/sahkan')).toHaveLength(0);
  });

  it('pesan server (422 bentrok, 409 sudah disahkan) tampil di lembar', async () => {
    pasang([rina], () => galat('overlap', 'Jam bentrok dengan shift Rina 10:00–14:00.', 422));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Sahkan Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Sahkan DW dadakan' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Sahkan' }));
    expect((await within(dlg).findByRole('alert')).textContent).toContain('bentrok');
    cleanup();

    pasang([rina], () => galat('sudah_disahkan', 'Sudah disahkan.', 409));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Sahkan Rina' }));
    const dlg2 = await screen.findByRole('dialog', { name: 'Sahkan DW dadakan' });
    fireEvent.click(within(dlg2).getByRole('button', { name: 'Sahkan' }));
    expect(await within(dlg2).findByRole('alert')).toBeTruthy();
  });
});

describe('Tolak', () => {
  it('catatan wajib dan menjelaskan tidak dibayar', async () => {
    pasang([rina]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Tolak DW dadakan' });
    expect(dlg.textContent).toContain('tidak dibayar');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Tolak' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Isi catatannya dulu.');
    expect(kiriman('/hris/dw/dadakan/tolak')).toHaveLength(0);
    fireEvent.change(within(dlg).getByRole('textbox'), { target: { value: 'Tidak ada permintaan' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Tolak' }));
    await waitFor(() => expect(kiriman('/hris/dw/dadakan/tolak')).toHaveLength(1));
    expect(badan('/hris/dw/dadakan/tolak')).toEqual({ dw_id: 'DW1', tgl: '2026-12-01', catatan: 'Tidak ada permintaan' });
  });
});
