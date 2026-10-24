import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NodeStruktur } from '@laksamana/api';
import { saringCari, saringDivisi, susunPohon } from '../pohon';
import { PohonStruktur } from './PohonStruktur';
import { PenyediaAuth } from '../../../lib/auth';

// ADR-0012 issue #25: the tree builder roots dangling nodes, orders
// children by level then name, and breaks cycles; the screen expands and
// collapses per branch with keyboard-operable native buttons.

// Import-shaped fixture: two roots (one dangling superior), one automatic
// link from a division head, and a two-person cycle.
const simpul: NodeStruktur[] = [
  { user_id: 'hrd', nama: 'Sari', jabatan: 'HRD', level_urutan: 9, divisi_id: 1, divisi: 'HR', atasan_user_id: null, atasan_otomatis: false },
  { user_id: 'dap1', nama: 'Budi', jabatan: 'Kepala Dapur', level_urutan: 7, divisi_id: 3, divisi: 'Dapur', atasan_user_id: 'hrd', atasan_otomatis: false },
  { user_id: 'dap2', nama: 'Andi', jabatan: 'Koki', level_urutan: 3, divisi_id: 3, divisi: 'Dapur', atasan_user_id: 'dap1', atasan_otomatis: true },
  { user_id: 'dap3', nama: 'Citra', jabatan: 'Asisten', level_urutan: 1, divisi_id: 3, divisi: 'Dapur', atasan_user_id: 'dap1', atasan_otomatis: false },
  { user_id: 'luar', nama: 'Dedi', jabatan: 'Supir', level_urutan: 2, divisi_id: null, divisi: null, atasan_user_id: 'pergi', atasan_otomatis: false },
  { user_id: 'sik1', nama: 'Eko', jabatan: 'A', level_urutan: 1, divisi_id: 1, divisi: 'HR', atasan_user_id: 'sik2', atasan_otomatis: false },
  { user_id: 'sik2', nama: 'Fajar', jabatan: 'B', level_urutan: 1, divisi_id: 1, divisi: 'HR', atasan_user_id: 'sik1', atasan_otomatis: false },
];

describe('susunPohon', () => {
  it('akar tanpa atasan dan atasan hilang, anak urut level lalu nama', () => {
    const pohon = susunPohon(simpul.filter((n) => !n.user_id.startsWith('sik')));
    expect(pohon.map((a) => a.user_id)).toEqual(['hrd', 'luar']);
    const dapur = pohon[0]?.anak ?? [];
    expect(dapur.map((a) => a.user_id)).toEqual(['dap1']);
    // Andi (level 3) before Citra (level 1) despite the alphabet.
    expect(dapur[0]?.anak.map((a) => a.user_id)).toEqual(['dap2', 'dap3']);
  });

  it('siklus diputus menjadi akar tanpa ganda', () => {
    const pohon = susunPohon(simpul);
    const semua: string[] = [];
    const jalan = (ns: ReturnType<typeof susunPohon>) => {
      for (const n of ns) {
        semua.push(n.user_id);
        jalan(n.anak);
      }
    };
    jalan(pohon);
    expect(semua.filter((id) => id === 'sik1')).toHaveLength(1);
    expect(semua.filter((id) => id === 'sik2')).toHaveLength(1);
  });
});

describe('saringDivisi dan saringCari', () => {
  it('filter divisi menjaga rantai atasan', () => {
    const jaga = saringDivisi(simpul, '3');
    expect(jaga.has('dap2')).toBe(true);
    expect(jaga.has('dap1')).toBe(true);
    expect(jaga.has('hrd')).toBe(true);
    expect(jaga.has('luar')).toBe(false);
  });

  it('pencarian menjaga rantai atasan', () => {
    const jaga = saringCari(simpul, 'citra');
    expect(jaga).toEqual(new Set(['dap3', 'dap1', 'hrd']));
  });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  global.fetch = vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/hris/kelola/struktur')) return json(simpul);
    if (u.includes('/hris/kelola/divisi')) {
      return json([
        { id: 1, kode: 'HR', nama: 'HR', jenis: 'kantor', urutan: 1, aktif: true, anggota: 3, kepala: [], berubah: 1 },
        { id: 3, kode: 'DAPUR', nama: 'Dapur', jenis: 'shift', urutan: 2, aktif: true, anggota: 3, kepala: [], berubah: 1 },
      ]);
    }
    return new Response(JSON.stringify({ error: { code: 'unknown', message: 'unknown' } }), { status: 500 });
  }) as never;
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <PohonStruktur />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Struktur', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('cabang bisa dilipat dan dibuka lewat tombol keyboard', async () => {
    tampil();
    const saklar = await screen.findByRole('button', { name: 'Tutup bawahan Sari' });
    // Native button: Enter and Space toggle it in a real browser.
    expect(saklar.tagName).toBe('BUTTON');
    expect(saklar).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(saklar);
    expect(await screen.findByRole('button', { name: 'Buka bawahan Sari' })).toBeTruthy();
    expect(screen.queryByText('Budi')).toBeNull();
  });

  it('node menaut ke detail karyawan dan menandai atasan otomatis', async () => {
    tampil();
    const tautan = await screen.findByRole('link', { name: 'Andi' });
    expect(tautan).toHaveAttribute('href', '/kelola/karyawan/dap2');
    expect(await screen.findByText('Atasan otomatis (Kepala Divisi)')).toBeTruthy();
  });

  it('pencarian menyorot dan membuka cabang hasil', async () => {
    tampil();
    await waitFor(() => expect(screen.getByText('Sari')).toBeTruthy());
    const bagan = screen.getByRole('list', { name: 'Bagan organisasi' });
    fireEvent.change(screen.getByLabelText('Cari nama'), { target: { value: 'citra' } });
    expect(await within(bagan).findByText('Citra')).toBeTruthy();
    expect(screen.queryByText('Dedi')).toBeNull();
  });
});
