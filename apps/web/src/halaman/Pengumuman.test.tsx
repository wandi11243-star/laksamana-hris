import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Pengumuman } from './Pengumuman';
import { PenyediaAuth } from '../lib/auth';
import { queryClient } from '../lib/query';

const detail = {
  id: 'p1', judul: 'Briefing', isi: 'Kumpul jam delapan.', cuplikan: 'Kumpul jam delapan.',
  status: 'draft', semua: false, divisi_ids: ['d1'], divisi_nama: ['Bar'],
  author_id: 'u1', author_name: 'Ayu', created_at: '2026-10-22T01:00:00Z', published_at: null,
  updated_at: '2026-10-22T01:00:00Z', berubah: 1,
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function pasangMock(admin: boolean) {
  let daftar = [] as typeof detail[];
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/pengumuman/options')) return json({
      bolehAturHak: admin, global: false, divisi: [{ id: 'd1', nama: 'Bar' }],
      pengguna: admin ? [{ id: 'u1', nama: 'Ayu Lestari' }] : undefined,
      grant: [],
    });
    if (u.endsWith('/hris/pengumuman?kelola=1')) return json(daftar);
    if (u.endsWith('/hris/pengumuman') && init?.method === 'POST') {
      daftar = [detail];
      return json(detail, 201);
    }
    if (u.endsWith('/hris/pengumuman/p1?kelola=1')) return json(detail);
    if (u.endsWith('/hris/pengumuman/grant') && init?.method === 'PUT') return json({ user_id: 'u1' }, 201);
    return json({ error: { code: 'unknown', message: 'unknown' } }, 500);
  }) as never;
  return global.fetch as ReturnType<typeof vi.fn>;
}

function tampil() {
  localStorage.setItem('hris_token', 'test-token');
  localStorage.setItem('hris_nama', 'Ayu');
  render(<QueryClientProvider client={queryClient}><PenyediaAuth><Pengumuman /></PenyediaAuth></QueryClientProvider>);
}

describe('Pengumuman', () => {
  afterEach(() => {
    cleanup();
    queryClient.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves a scoped draft using server-owned author data', async () => {
    const fetchMock = pasangMock(false);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: 'Tulis pengumuman' }));
    fireEvent.change(await screen.findByLabelText('Judul'), { target: { value: 'Briefing' } });
    fireEvent.change(screen.getByLabelText('Isi pengumuman'), { target: { value: 'Kumpul jam delapan.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan draf' }));

    expect(await screen.findByText('Draf tersimpan. Periksa kembali sebelum diterbitkan.')).toBeTruthy();
    const call = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/hris/pengumuman')
      && (c[1] as RequestInit | undefined)?.method === 'POST');
    const body = JSON.parse(String((call?.[1] as RequestInit).body));
    expect(body).toMatchObject({ judul: 'Briefing', isi: 'Kumpul jam delapan.', semua: false, divisi_ids: ['d1'] });
    expect(body).not.toHaveProperty('author_id');
  });

  it('shows named grant choices only to admins and sends scoped grants', async () => {
    const fetchMock = pasangMock(true);
    tampil();
    expect(await screen.findByText('Hak pengelola pengumuman')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Pilih karyawan'), { target: { value: 'u1' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Semua divisi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Berikan hak' }));

    await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith('/hris/pengumuman/grant')
      && (c[1] as RequestInit | undefined)?.method === 'PUT')).toBe(true));
    const call = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/hris/pengumuman/grant')
      && (c[1] as RequestInit | undefined)?.method === 'PUT');
    expect(JSON.parse(String((call?.[1] as RequestInit).body))).toEqual({
      user_id: 'u1', semua_divisi: true, divisi_ids: [],
    });
  });
});
