import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { PekerjaHarian } from './PekerjaHarian';

// HRD queue of DW attendance corrections: current record vs the request,
// decide with a note (required on Tolak), server refusals shown inline.

const overview = {
  setting: { tarif: {}, jamDasar: 6, tambahanPanjang: 0, jam: [] },
  pekerja: [], permintaan: [], ajuan: [],
  peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: 'HR', divisi: [] },
};
const rina = {
  id: 'K1', ajuan_id: 'A1', tgl: '2026-12-01', jenis: 'HADIR', jam_masuk: '10:05:00', jam_pulang: null, alasan: 'Absen gagal',
  status: 'MENUNGGU', catatan_hrd: null, dibuat: '2026-12-02 08:00:00', nama: 'Rina', mulai: '10:00', selesai: '18:00',
  divisi: 'bar', posisi: 'Bar Helper', hadir: 'ALFA', absen: null,
};
const sari = {
  ...rina, id: 'K2', nama: 'Sari', jenis: 'PULANG', jam_masuk: null, jam_pulang: '18:00:00', alasan: 'HP mati', hadir: 'HADIR',
  absen: { masuk: '10:01', pulang: null, lupa_pulang: true },
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status });
const galat = (code: string, message: string, status: number) => new Response(JSON.stringify({ error: { code, message } }), { status });

function pasang(daftar: unknown[], tulis?: (url: string, body: Record<string, unknown>) => Response) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/dw/overview')) return json(overview);
    if (u.includes('/hris/dw/koreksi?')) return json(daftar);
    if (u.includes('/hris/dw/dadakan?')) return json([]);
    if (init?.method && init.method !== 'GET') return tulis ? tulis(u, JSON.parse(String(init.body ?? '{}'))) : json({ ok: true });
    return galat('x', 'x', 500);
  }) as never;
}
function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/dw?tab=koreksi']}>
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

describe('Koreksi absen DW (HRD)', () => {
  it('tab punya lencana jumlah; baris membandingkan catatan sekarang dengan permintaan', async () => {
    pasang([rina, sari]);
    tampil();
    expect(await screen.findByRole('button', { name: 'Koreksi absen (2)' })).toBeTruthy();
    const kartuRina = (await screen.findByText('Rina')).closest('li') as HTMLElement;
    expect(kartuRina.textContent).toContain('Saya hadir tapi tercatat tidak hadir');
    expect(kartuRina.textContent).toContain('Tidak hadir, belum ada absen');
    expect(kartuRina.textContent).toContain('Masuk 10:05');
    expect(kartuRina.textContent).toContain('Alasan: Absen gagal');
    const kartuSari = screen.getByText('Sari').closest('li') as HTMLElement;
    expect(kartuSari.textContent).toContain('Hadir, Masuk 10:01');
    expect(kartuSari.textContent).toContain('Pulang 18:00');
  });

  it('kosong', async () => {
    pasang([]);
    tampil();
    expect(await screen.findByText('Tidak ada koreksi DW yang perlu diputuskan.')).toBeTruthy();
  });

  it('setujui tanpa catatan kirim SETUJU', async () => {
    pasang([rina]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui koreksi Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Setujui koreksi absen' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(kiriman('/hris/dw/koreksi/K1/putus')).toHaveLength(1));
    expect(badan('/hris/dw/koreksi/K1/putus')).toEqual({ keputusan: 'SETUJU', catatan: '' });
  });

  it('tolak: catatan wajib', async () => {
    pasang([rina]);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tolak koreksi Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Tolak koreksi absen' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Tolak' }));
    expect(await within(dlg).findByRole('alert')).toHaveTextContent('Isi catatannya dulu.');
    expect(kiriman('/hris/dw/koreksi/K1/putus')).toHaveLength(0);
    fireEvent.change(within(dlg).getByRole('textbox'), { target: { value: 'Tidak ada bukti' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Tolak' }));
    await waitFor(() => expect(kiriman('/hris/dw/koreksi/K1/putus')).toHaveLength(1));
    expect(badan('/hris/dw/koreksi/K1/putus')).toEqual({ keputusan: 'TOLAK', catatan: 'Tidak ada bukti' });
  });

  it('minggu lunas dari server tampil di lembar', async () => {
    pasang([rina], () => galat('minggu_lunas', 'Upah minggu itu sudah dibayar.', 422));
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui koreksi Rina' }));
    const dlg = await screen.findByRole('dialog', { name: 'Setujui koreksi absen' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Setujui' }));
    expect(await within(dlg).findByRole('alert')).toBeTruthy();
  });
});
