import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayrollStrukturMassal } from './PayrollStrukturMassal';
import { PenyediaAuth } from '../../lib/auth';

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });

function tampil() {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'POST') return json({ tersimpan: 1 });
    if (u.includes('/hris/kelola/karyawan')) return json([
      { user_id: 'u1', nama: 'Ayu', divisi: { nama: 'Bar' }, jabatan: null },
      { user_id: 'u2', nama: 'Budi', divisi: null, jabatan: null },
    ]);
    if (u.includes('/struktur/semua')) return json([
      { user_id: 'u1', pokok: 3000000, tunjangan: [{ nama: 'Jabatan', nominal: 500000, kena_pajak: false, kena_bpjs: true }], bank_nama: 'BRI', bank_no: '99', npwp: '', ptkp: 'TK/0', probation: false },
    ]);
    return json({ versi: 1, bankUtama: 'BCA', daftarBank: ['BCA', 'BRI'] });
  });
  global.fetch = f as never;
  localStorage.setItem('hris_token', 'tes');
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <PenyediaAuth>
          <PayrollStrukturMassal />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return f;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PayrollStrukturMassal', () => {
  it('menandai yang belum diisi dan memuat angka yang sudah ada', async () => {
    tampil();
    expect(await screen.findByText('Belum diisi')).toBeTruthy();
    expect(screen.getByLabelText('Gaji pokok Ayu')).toHaveValue('3000000');
    expect(screen.getByText(/1 dari 2 karyawan aktif/)).toBeTruthy();
  });

  it('hanya mengirim baris yang diubah dan menjaga tanda pajak', async () => {
    const f = tampil();
    await screen.findByLabelText('Gaji pokok Ayu');
    fireEvent.change(screen.getByLabelText('Gaji pokok Ayu'), { target: { value: '3500000' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan 1 karyawan/ }));
    expect(await screen.findByRole('status')).toHaveTextContent(/tersimpan/);
    const post = f.mock.calls.find(([, i]) => i?.method === 'POST')!;
    const body = JSON.parse(String(post[1]?.body));
    expect(body.baris).toHaveLength(1);
    expect(body.baris[0]).toMatchObject({ user_id: 'u1', pokok: 3500000, bank_nama: 'BRI', bank_no: '99' });
    expect(body.baris[0].tunjangan[0]).toMatchObject({ nama: 'Jabatan', nominal: 500000, kena_pajak: false });
  });

  it('menyaring yang belum diisi', async () => {
    tampil();
    await screen.findByLabelText('Gaji pokok Ayu');
    fireEvent.click(screen.getByRole('checkbox', { name: /belum diisi/i }));
    await waitFor(() => expect(screen.queryByLabelText('Gaji pokok Ayu')).toBeNull());
    expect(screen.getByLabelText('Gaji pokok Budi')).toBeTruthy();
  });
});
