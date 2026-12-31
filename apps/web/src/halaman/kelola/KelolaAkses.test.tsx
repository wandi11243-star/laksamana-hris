import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { KelolaAkses } from './KelolaAkses';

const akun = [
  { id: 'u-sa', name: 'Sinta Admin', username: 'sinta', keterangan: 'HRD', active: true, modules: ['hris'], adminModules: ['*'] },
  { id: 'u-budi', name: 'Budi Kru', username: 'budi', keterangan: 'Barista', active: true, modules: ['hris'], adminModules: [] },
  { id: 'u-agen', name: 'Agent Uji', username: 'agent.uji', keterangan: '', active: true, modules: ['hris'], adminModules: [] },
];
const dw = { setting: {}, permintaan: [], ajuan: [], peran: { hrd: 1 }, pekerja: [{ id: 'DW1', nama: 'Rani DW', status: 'AKTIF', divisi: 'Operasional', akun: { status: 'AKTIF' } }] };

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });
const tolak = (status: number, code: string) => new Response(JSON.stringify({ error: { code, message: code } }), { status });

function pasangMock({ superadmin = true, halaman = true } = {}) {
  const ditutup: Record<string, string[]> = {};
  const kiriman: { url: string; body: unknown }[] = [];
  global.fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { userId?: string; halaman?: string; boleh?: boolean };
      kiriman.push({ url, body });
      if (body.userId && body.halaman) ditutup[body.userId] = body.boleh ? [] : [body.halaman];
      return json({});
    }
    if (url.endsWith('/me')) return json({ adminModules: superadmin ? ['*'] : ['hris'] });
    if (url.endsWith('/hris/me/today')) return json({ lingkup: 'semua', bolehKelola: true, perhatian: [], siapa: { id: 'u-sa', nama: 'Sinta Admin' } });
    if (url.endsWith('/account/users')) return json(akun);
    if (url.endsWith('/account/modules')) return json([{ key: 'hris', label: 'HRIS', active: true }, { key: 'stock', label: 'Stock', active: true }]);
    if (url.endsWith('/hris/akses-halaman')) return halaman ? json(ditutup) : tolak(404, 'not_found');
    if (url.endsWith('/hris/settings')) return json({ agenRekrutmen: ['u-agen'] });
    if (url.includes('/dw/overview')) return json(dw);
    return tolak(500, 'unknown');
  }) as never;
  return kiriman;
}

function tampil() {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PenyediaAuth>
          <KelolaAkses />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function buka(nama: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Atur akses ${nama}` }));
  return screen.findByRole('dialog', { name: nama });
}

describe('Kelola Akses', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('hanya untuk superadmin', async () => {
    pasangMock({ superadmin: false });
    tampil();
    expect((await screen.findByRole('alert')).textContent).toBe('Kelola Akses hanya untuk superadmin.');
  });

  it('menampilkan karyawan dan pekerja harian, bisa disaring', async () => {
    pasangMock();
    tampil();
    const daftar = await screen.findByRole('list', { name: 'Daftar orang' });
    await waitFor(() => expect(within(daftar).getByText('Rani DW')).toBeTruthy());
    expect(within(daftar).getByText('Budi Kru')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Pekerja harian ·/ }));
    expect(screen.queryByText('Budi Kru')).toBeNull();
    expect(screen.getByText('Rani DW')).toBeTruthy();
  });

  it('menutup satu halaman dan satu modul untuk satu orang', async () => {
    const kiriman = pasangMock();
    tampil();
    const lembar = await buka('Budi Kru');
    const kru = await within(lembar).findByRole('group', { name: 'Layar kru' });
    fireEvent.click(within(kru).getByRole('switch', { name: 'Riwayat' }));
    await waitFor(() => expect(within(lembar).getByRole('status').textContent).toBe('Riwayat ditutup.'));
    expect(kiriman[0]).toEqual({ url: expect.stringContaining('/hris/akses-halaman'), body: { userId: 'u-budi', halaman: '/riwayat', boleh: false } });
    expect(within(lembar).queryByRole('switch', { name: 'Stock' })).toBeNull();
    fireEvent.click(within(lembar).getByRole('switch', { name: 'Akses Teams' }));
    await waitFor(() => expect(kiriman).toHaveLength(2));
    expect(kiriman[1]).toEqual({ url: expect.stringContaining('/account/users/u-budi/access'), body: { module: 'stock', access: true } });
  });

  it('akun bot ditandai rekrutmen saja dan hanya bisa dimatikan', async () => {
    const kiriman = pasangMock();
    tampil();
    const daftar = await screen.findByRole('list', { name: 'Daftar orang' });
    await waitFor(() => expect(within(daftar).getByText('Rekrutmen saja')).toBeTruthy());
    expect(within(daftar).getByText('agent.uji')).toBeTruthy();
    const lembar = await buka('Agent Uji');
    expect(within(lembar).getAllByRole('switch')).toHaveLength(2);
    expect(within(lembar).queryByRole('switch', { name: 'Riwayat' })).toBeNull();
    expect(within(lembar).queryByRole('switch', { name: /Admin HRIS/ })).toBeNull();
    fireEvent.click(within(lembar).getByRole('switch', { name: /Akun aktif/ }));
    await waitFor(() => expect(kiriman[0]).toEqual({ url: expect.stringContaining('/account/users/u-agen/active'), body: { active: false } }));
  });

  it('pekerja harian hanya punya halaman Pekerja Harian', async () => {
    const kiriman = pasangMock();
    tampil();
    const lembar = await buka('Rani DW');
    const grup = await within(lembar).findByRole('group', { name: 'Layar Pekerja Harian' });
    expect(within(lembar).queryByRole('switch', { name: 'Akses HRIS' })).toBeNull();
    fireEvent.click(within(grup).getByRole('switch', { name: 'Upah saya' }));
    await waitFor(() => expect(kiriman[0]?.body).toEqual({ userId: 'dw:DW1', halaman: '/upah-saya', boleh: false }));
  });

  it('server lama: akses per halaman diberi tahu belum didukung', async () => {
    pasangMock({ halaman: false });
    tampil();
    const lembar = await buka('Budi Kru');
    expect((await within(lembar).findByRole('alert')).textContent).toContain('Server belum mendukung');
    expect(within(lembar).getByRole('switch', { name: 'Akses HRIS' })).toBeTruthy();
  });
});
