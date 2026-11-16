import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../lib/auth';
import { Kalender } from './Kalender';

describe('Kalender kru', () => {
  afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

  it('memberi label tiga jenis libur, termasuk Cuti bersama', async () => {
    localStorage.setItem('hris_token', 't');
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ data: [
      { id: 'h1', tanggal: '2026-11-10', nama: 'Hari Pahlawan', jenis: 'NASIONAL', sumber: 'HR' },
      { id: 'h2', tanggal: '2026-11-20', nama: 'Libur kantor', jenis: 'PERUSAHAAN', sumber: 'HR' },
      { id: 'h3', tanggal: '2026-12-24', nama: 'Cuti bersama Natal', jenis: 'CUTI_BERSAMA', sumber: 'HR' },
    ] }))) as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<MemoryRouter><QueryClientProvider client={qc}><PenyediaAuth><Kalender /></PenyediaAuth></QueryClientProvider></MemoryRouter>);
    const baris = (nama: RegExp) => screen.findByText(nama).then((el) => el.closest('li') as HTMLElement);
    expect(within(await baris(/Hari Pahlawan/)).getByText('Libur nasional')).toBeTruthy();
    expect(within(await baris(/Libur kantor/)).getByText('Libur perusahaan')).toBeTruthy();
    expect(within(await baris(/Cuti bersama Natal/)).getByText('Cuti bersama')).toBeTruthy();
  });
});
