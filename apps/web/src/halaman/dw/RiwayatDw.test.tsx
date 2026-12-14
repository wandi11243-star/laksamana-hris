import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { geserBulan } from '../../lib/dw-riwayat';
import { hariIniWib } from '../../lib/tanggal-wib';
import { RiwayatDw } from './RiwayatDw';

vi.mock('../../lib/absen-manual', () => ({ fotoKeBase64: vi.fn(async () => 'QUJD') }));

const json = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status });
const galat = (code: string, message: string, status: number) => new Response(JSON.stringify({ error: { code, message } }), { status });

const baris = (extra: Record<string, unknown>) => ({
  ajuan_id: 'A1', tgl: '2026-11-03', mulai: '10:00', selesai: '18:00', divisi: 'floor', posisi: 'Waiter/Waitress',
  hadir: 'HADIR', hadir_sumber: 'ABSEN', absen: { masuk: '10:02', pulang: '18:01', lupa_pulang: false },
  dadakan: false, status_dadakan: null, koreksi: null, boleh_koreksi: false, ...extra,
});
const riwayat = {
  bulan: '2026-11',
  ringkasan: { shift: 5, hadir: 2, telat: 1, alfa: 1, belum: 0, lupa_pulang: 1, dadakan: 1 },
  rows: [
    baris({}),
    baris({ ajuan_id: 'A2', tgl: '2026-11-04', hadir: 'ALFA', hadir_sumber: '', absen: null, boleh_koreksi: true }),
    baris({ ajuan_id: 'A3', tgl: '2026-11-05', hadir: 'HADIR', absen: { masuk: '10:00', pulang: null, lupa_pulang: true }, boleh_koreksi: true }),
    baris({ ajuan_id: 'A4', tgl: '2026-11-06', hadir: 'ALFA', absen: null, koreksi: { id: 'K9', jenis: 'HADIR', status: 'MENUNGGU' }, boleh_koreksi: false }),
    baris({ ajuan_id: null, tgl: '2026-11-07', dadakan: true, status_dadakan: 'DITOLAK', hadir: '', absen: { masuk: '09:00', pulang: '12:00', lupa_pulang: false } }),
  ],
};
const koreksiSaya = [
  { id: 'K9', ajuan_id: 'A4', tgl: '2026-11-06', jenis: 'HADIR', jam_masuk: '10:00:00', jam_pulang: null, alasan: 'Lupa absen', status: 'MENUNGGU', catatan_hrd: null, dibuat: '2026-11-07 08:00:00' },
  { id: 'K8', ajuan_id: 'A0', tgl: '2026-11-01', jenis: 'PULANG', jam_masuk: null, jam_pulang: '18:00:00', alasan: 'HP mati', status: 'DITOLAK', catatan_hrd: 'Tidak ada bukti', dibuat: '2026-11-02 08:00:00' },
];

function pasang(tulis?: (url: string, body: Record<string, unknown>) => Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method && init.method !== 'GET') return tulis ? tulis(u, JSON.parse(String(init.body ?? '{}'))) : json({ ok: true });
    if (u.includes('/hris/me/dw-riwayat')) return json(riwayat);
    if (u.includes('/hris/me/dw-koreksi')) return json(koreksiSaya);
    return galat('x', 'x', 500);
  }) as never;
}
function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><RiwayatDw /></PenyediaAuth>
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

describe('Riwayat absen DW', () => {
  it('menampilkan ringkasan, baris per hari, jam absen, dadakan dan status koreksi', async () => {
    pasang();
    tampil();
    const ringkas = await screen.findByRole('list', { name: 'Ringkasan bulan ini' });
    expect(ringkas.textContent).toContain('Hadir 2');
    expect(ringkas.textContent).toContain('Tidak hadir 1');
    expect(ringkas.textContent).toContain('Lupa pulang 1');
    expect(ringkas.textContent).toContain('Dadakan 1');
    const hari1 = screen.getByRole('heading', { name: /3 November 2026/ }).closest('li') as HTMLElement;
    expect(hari1.textContent).toContain('10:00–18:00');
    expect(hari1.textContent).toContain('Masuk 10:02 · Pulang 18:01');
    expect(within(hari1).queryByRole('button', { name: /Ajukan koreksi/ })).toBeNull();
    const hari3 = screen.getByRole('heading', { name: /5 November 2026/ }).closest('li') as HTMLElement;
    expect(hari3.textContent).toContain('Lupa absen pulang');
    const hari4 = screen.getByRole('heading', { name: /6 November 2026/ }).closest('li') as HTMLElement;
    expect(hari4.textContent).toContain('Menunggu HR');
    expect(within(hari4).queryByRole('button', { name: /Ajukan koreksi/ })).toBeNull();
    const dadakan = screen.getByRole('heading', { name: /7 November 2026/ }).closest('li') as HTMLElement;
    expect(dadakan.textContent).toContain('Absen tanpa penugasan');
    expect(dadakan.textContent).toContain('Ditolak');
  });

  it('daftar Koreksi saya: status, catatan HR, Batalkan hanya saat menunggu', async () => {
    pasang();
    tampil();
    const bagian = await screen.findByRole('region', { name: 'Koreksi saya' });
    expect(bagian.textContent).toContain('Catatan HR: Tidak ada bukti');
    expect(within(bagian).getAllByRole('button', { name: /Batalkan koreksi/ })).toHaveLength(1);
    fireEvent.click(within(bagian).getByRole('button', { name: /Batalkan koreksi/ }));
    await waitFor(() => expect(kiriman('/hris/me/dw-koreksi/K9/batal')).toHaveLength(1));
    expect(await screen.findByText('Koreksi dibatalkan.')).toBeTruthy();
  });

  it('bulan: tombol sebelumnya meminta bulan lain, berikutnya mati di bulan ini', async () => {
    pasang();
    tampil();
    const ini = hariIniWib().slice(0, 7);
    await screen.findByRole('list', { name: 'Ringkasan bulan ini' });
    expect(screen.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Bulan sebelumnya' }));
    await waitFor(() => {
      const urls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes(`bulan=${geserBulan(ini, -1)}`))).toBe(true);
    });
  });
});

async function lampirkanFoto(dlg: HTMLElement) {
  fireEvent.change(within(dlg).getByLabelText('Foto bukti absen'), { target: { files: [new File(['x'], 'bukti.jpg', { type: 'image/jpeg' })] } });
  await within(dlg).findByAltText('Foto bukti yang dipilih');
}

describe('Form koreksi DW', () => {
  it('tercatat tidak hadir: tanya jam masuk, alasan wajib, kirim jenis HADIR', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Ajukan koreksi 4 November 2026/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Ajukan koreksi' });
    expect(dlg.textContent).toContain('Saya hadir tapi tercatat tidak hadir');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Kirim ke HR' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Jam masuk wajib diisi.');
    fireEvent.change(within(dlg).getByLabelText('Jam masuk'), { target: { value: '10:05' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Kirim ke HR' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Tulis alasannya dulu.');
    expect(kiriman('/hris/me/dw-koreksi')).toHaveLength(0);
    fireEvent.change(within(dlg).getByLabelText('Alasan'), { target: { value: ' Absen gagal, sinyal jelek ' } });
    await lampirkanFoto(dlg);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Kirim ke HR' }));
    await waitFor(() => expect(kiriman('/hris/me/dw-koreksi')).toHaveLength(1));
    expect(badan('/hris/me/dw-koreksi')).toEqual({ ajuan_id: 'A2', jenis: 'HADIR', jam_masuk: '10:05', alasan: 'Absen gagal, sinyal jelek', foto: 'QUJD' });
    expect(await screen.findByText('Koreksi terkirim. HR akan memeriksanya.')).toBeTruthy();
  });

  it('lupa absen pulang: tanya jam pulang, kirim jenis PULANG', async () => {
    pasang();
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Ajukan koreksi 5 November 2026/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Ajukan koreksi' });
    expect(dlg.textContent).toContain('Lupa atau salah absen pulang');
    expect(dlg.textContent).toContain('Tercatat masuk 10:00');
    fireEvent.change(within(dlg).getByLabelText('Jam pulang'), { target: { value: '18:00' } });
    fireEvent.change(within(dlg).getByLabelText('Alasan'), { target: { value: 'Lupa' } });
    await lampirkanFoto(dlg);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Kirim ke HR' }));
    await waitFor(() => expect(kiriman('/hris/me/dw-koreksi')).toHaveLength(1));
    expect(badan('/hris/me/dw-koreksi')).toEqual({ ajuan_id: 'A3', jenis: 'PULANG', jam_pulang: '18:00', alasan: 'Lupa', foto: 'QUJD' });
  });

  it('galat server tampil di lembar: minggu lunas dan koreksi sudah ada', async () => {
    pasang(() => galat('minggu_lunas', 'x', 422));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Ajukan koreksi 4 November 2026/ }));
    const dlg = await screen.findByRole('dialog', { name: 'Ajukan koreksi' });
    fireEvent.change(within(dlg).getByLabelText('Jam masuk'), { target: { value: '10:05' } });
    fireEvent.change(within(dlg).getByLabelText('Alasan'), { target: { value: 'Sinyal' } });
    await lampirkanFoto(dlg);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Kirim ke HR' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Upah minggu itu sudah dibayar');
    cleanup();

    pasang(() => galat('koreksi_sudah_ada', 'x', 409));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Ajukan koreksi 4 November 2026/ }));
    const dlg2 = await screen.findByRole('dialog', { name: 'Ajukan koreksi' });
    fireEvent.change(within(dlg2).getByLabelText('Jam masuk'), { target: { value: '10:05' } });
    fireEvent.change(within(dlg2).getByLabelText('Alasan'), { target: { value: 'Sinyal' } });
    await lampirkanFoto(dlg2);
    fireEvent.click(within(dlg2).getByRole('button', { name: 'Kirim ke HR' }));
    expect(await within(dlg2).findByRole('alert')).toHaveTextContent('sudah diajukan');
  });
});
