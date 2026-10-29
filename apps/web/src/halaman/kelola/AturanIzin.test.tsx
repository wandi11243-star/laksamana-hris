import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { AturanIzin } from './AturanIzin';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';

vi.mock('../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), halaman: vi.fn() },
    sesiMati: () => false,
  };
});

function tampil() {
  // klien.get is stubbed per test: the preview endpoint answers the policy,
  // and pratinjauLokal covers network errors only (see aturan-izin.ts).
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><AturanIzin /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('AturanIzin', () => {
  afterEach(() => cleanup());

  it('menampilkan jalur HR lalu Finance untuk cuti 4 hari', async () => {
    (klien.get as Mock).mockImplementation(async (url: string) => {
      if (url.startsWith('/hris/izin-policy/preview')) {
        return { jenis: 'CUTI', hari: 4, tahapan: [
          { urutan: 1, peran: 'KEPALA_DIVISI', aturan: 'SATU_CUKUP', min_hari: null },
          { urutan: 2, peran: 'HR', aturan: 'SATU_CUKUP', min_hari: null },
          { urutan: 3, peran: 'FINANCE', aturan: 'SATU_CUKUP', min_hari: 4 },
        ] };
      }
      throw new Error(`unexpected ${url}`);
    });
    tampil();
    const jalur = await screen.findByRole('list', { name: 'Jalur persetujuan' });
    const langkah = within(jalur).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(langkah).toHaveLength(3);
    expect(langkah[1]).toContain('HR');
    expect(langkah[2]).toContain('Finance');
    const panggil = (klien.get as Mock).mock.calls.map((c) => String(c[0]));
    expect(panggil.some((u) => u.includes('/hris/izin-policy/preview?') && u.includes('divisi_id=') && u.includes('jenis=CUTI') && u.includes('dari=') && u.includes('sampai='))).toBe(true);
  });

  it('pakai acuan lokal saat jaringan gagal', async () => {
    (klien.get as Mock).mockRejectedValue(new Error('down'));
    tampil();
    const jalur = await screen.findByRole('list', { name: 'Jalur persetujuan' });
    const langkah = within(jalur).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(langkah).toHaveLength(3);
    expect(langkah[2]).toContain('Finance');
  });
});
