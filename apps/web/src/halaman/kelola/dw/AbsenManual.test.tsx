import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../../lib/auth';
import { PekerjaHarian } from './PekerjaHarian';

// HRD manual attendance for a DW: the sheet needs the photo and reason before
// anything is sent.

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
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}
function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

function pasang(kirim: (url: string) => void) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/dw/overview')) return json(overview);
    if (u.includes('/hris/dw/dadakan?') || u.includes('/hris/dw/koreksi')) return json([]);
    if (init?.method && init.method !== 'GET') {
      kirim(u);
      return json({ ok: true });
    }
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

afterEach(cleanup);

describe('Tambah absen manual', () => {
  it('menolak simpan tanpa foto dan alasan, dan tidak mengirim apa pun', async () => {
    const kirim = vi.fn();
    pasang(kirim);
    tampil('/kelola/dw');
    fireEvent.click(await screen.findByRole('button', { name: /Tambah absen manual/ }));
    const lembar = await screen.findByRole('dialog');
    fireEvent.change(within(lembar).getByLabelText('Daily worker'), { target: { value: 'DW1' } });
    fireEvent.change(within(lembar).getByLabelText('Jam masuk'), { target: { value: '09:10' } });
    fireEvent.click(within(lembar).getByRole('button', { name: 'Simpan absen' }));
    expect((await within(lembar).findByRole('alert')).textContent).toContain('Foto absen masuk wajib');
    expect(kirim).not.toHaveBeenCalled();
  });
});
