import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { PengaturanPergantianGaji } from './PengaturanPergantianGaji';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status, headers: { 'Content-Type': 'application/json' } });
}

function pasang(opsi: { admin: boolean; tersimpan?: string; gagal?: boolean }) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === 'PUT') {
      if (opsi.gagal) {
        return new Response(JSON.stringify({ error: { code: 'forbidden', message: 'Hanya Admin Modul HRIS yang boleh mengubah aturan pergantian gaji.' } }), { status: 403 });
      }
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      return json({ versi: 9, ...body });
    }
    if (u.includes('/hris/payroll/pengaturan')) return json({ versi: 8, pergantianGaji: opsi.tersimpan ?? 'prorata' });
    if (u.includes('/hris/me/today')) return json({ lingkup: 'semua', bolehKelola: true, bolehAturKomponen: opsi.admin, perhatian: [] });
    return json({});
  });
  global.fetch = f as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PengaturanPergantianGaji />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
  return f;
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PengaturanPergantianGaji', () => {
  it('Admin HRIS: mengganti pilihan, membaca peringatan, dan hanya mengirim pergantianGaji', async () => {
    const f = pasang({ admin: true });
    const pilih = await screen.findByLabelText(/perubahan gaji di tengah bulan/i);
    await waitFor(() => expect(pilih).toBeEnabled());
    expect(pilih).toHaveValue('prorata');
    expect(screen.getByRole('button', { name: /simpan aturan pergantian gaji/i })).toBeDisabled();
    expect(screen.getByText(/menggugurkan persetujuan draf yang berjalan/i)).toBeInTheDocument();

    fireEvent.change(pilih, { target: { value: 'bulan_berikutnya' } });
    expect(screen.getByText(/gaji baru mulai tanggal 1 bulan berikutnya/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /simpan aturan pergantian gaji/i }));

    expect(await screen.findByText(/konfirmasi aturan pergantian gaji/i)).toBeInTheDocument();
    expect(screen.getAllByText(/menggugurkan persetujuan draf yang berjalan/i).length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: /ya, simpan aturan/i }));

    expect(await screen.findByText(/aturan pergantian gaji tersimpan \(versi 9\)/i)).toBeInTheDocument();
    const put = f.mock.calls.find(([, i]) => i?.method === 'PUT')!;
    expect(JSON.parse(String(put[1]?.body))).toEqual({ pergantianGaji: 'bulan_berikutnya' });
  });

  it('bukan Admin HRIS: hanya baca, tanpa tombol simpan', async () => {
    pasang({ admin: false });
    const pilih = await screen.findByLabelText(/perubahan gaji di tengah bulan/i);
    expect(await screen.findByText(/hanya admin hris yang dapat mengubah aturan pergantian gaji/i)).toBeInTheDocument();
    expect(pilih).toBeDisabled();
    expect(screen.queryByRole('button', { name: /simpan aturan pergantian gaji/i })).not.toBeInTheDocument();
  });

  it('gagal simpan menampilkan pesan server dan menjaga pilihan', async () => {
    pasang({ admin: true, gagal: true });
    const pilih = await screen.findByLabelText(/perubahan gaji di tengah bulan/i);
    await waitFor(() => expect(pilih).toBeEnabled());
    fireEvent.change(pilih, { target: { value: 'bulan_berikutnya' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan aturan pergantian gaji/i }));
    fireEvent.click(await screen.findByRole('button', { name: /ya, simpan aturan/i }));
    expect(await screen.findByText(/hanya admin modul hris yang boleh mengubah aturan pergantian gaji/i)).toBeInTheDocument();
    expect(pilih).toHaveValue('bulan_berikutnya');
  });
});
