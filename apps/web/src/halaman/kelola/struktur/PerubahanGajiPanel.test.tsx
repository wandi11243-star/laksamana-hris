import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PerubahanGaji } from '@/lib/payroll-api';
import { PenyediaAuth } from '../../../lib/auth';
import { PerubahanGajiPanel } from './PerubahanGajiPanel';
import type { FormStrukturData } from './types';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const FORM: FormStrukturData = {
  pokok: 2700000,
  tunjangan: [],
  tarifMakan: null,
  bank: 'BCA',
  rekening: '1',
  npwp: '',
  ptkp: 'TK/0',
  status: 'tetap',
};

function perubahan(sisa: Partial<PerubahanGaji>): PerubahanGaji {
  return { id: 'p1', berlakuBulan: '2099-01', berlakuTanggal: null, pokok: 3000000, totalTunjangan: 0, alasan: '', oleh: 'HR', ...sisa };
}

function pasang(mode: string | undefined, daftar: PerubahanGaji[] = []) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/hris/payroll/pengaturan') && (init?.method ?? 'GET') === 'GET') {
      return json({ versi: 3, ...(mode === undefined ? {} : { pergantianGaji: mode }) });
    }
    return json({ id: 'baru' });
  });
  global.fetch = f as never;
  const onSukses = vi.fn();
  const onGalat = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PerubahanGajiPanel userId="u1" form={FORM} daftarPerubahan={daftar} onSukses={onSukses} onGalat={onGalat} onRefresh={() => undefined} />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
  return { f, onSukses, onGalat };
}

function kirimanPost(f: ReturnType<typeof pasang>['f']): Record<string, unknown> {
  const panggil = f.mock.calls.find(([, i]) => i?.method === 'POST');
  expect(panggil).toBeTruthy();
  return JSON.parse(String(panggil![1]?.body)) as Record<string, unknown>;
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PerubahanGajiPanel', () => {
  it('prorata: memilih tanggal, menjelaskan pembagian per tanggal, dan mengirim bulan serta tanggal', async () => {
    const { f, onSukses } = pasang('prorata');
    const tanggal = await screen.findByLabelText(/berlaku mulai tanggal/i);
    expect(tanggal).toHaveAttribute('type', 'date');
    expect(screen.getByText(/dibagi per tanggal: gaji lama sampai sehari sebelum tanggal ini/i)).toBeInTheDocument();

    fireEvent.change(tanggal, { target: { value: '2026-10-22' } });
    fireEvent.change(screen.getByLabelText(/gaji pokok baru/i), { target: { value: '3240000' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan gaji/i }));

    await waitFor(() => expect(onSukses).toHaveBeenCalled());
    expect(kirimanPost(f)).toMatchObject({ berlaku_bulan: '2026-10', berlaku_tanggal: '2026-10-22', pokok: 3240000 });
    expect(onSukses.mock.calls[0]?.[0]).toContain('22 Oktober 2026');
  });

  it('prorata: menolak simpan tanpa tanggal', async () => {
    const { f, onGalat } = pasang('prorata');
    await screen.findByLabelText(/berlaku mulai tanggal/i);
    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan gaji/i }));
    expect(onGalat).toHaveBeenCalledWith('Pilih tanggal mulai berlakunya perubahan gaji.');
    expect(f.mock.calls.some(([, i]) => i?.method === 'POST')).toBe(false);
  });

  it('bulan_berikutnya: tetap memilih bulan dan tidak mengirim tanggal', async () => {
    const { f, onSukses } = pasang('bulan_berikutnya');
    await waitFor(() => expect(screen.getByText(/berlaku mulai tanggal 1 bulan yang dipilih/i)).toBeInTheDocument());
    const bulan = screen.getByLabelText(/berlaku mulai/i);
    expect(bulan).toHaveAttribute('type', 'month');
    expect(screen.queryByText(/dibagi per tanggal/i)).not.toBeInTheDocument();

    fireEvent.change(bulan, { target: { value: '2027-01' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan perubahan gaji/i }));
    await waitFor(() => expect(onSukses).toHaveBeenCalled());
    const body = kirimanPost(f);
    expect(body).toMatchObject({ berlaku_bulan: '2027-01' });
    expect(body).not.toHaveProperty('berlaku_tanggal');
  });

  it('server tanpa aturan pergantian: pilihan bulan yang aman', async () => {
    pasang(undefined);
    const bulan = await screen.findByLabelText(/berlaku mulai/i);
    await waitFor(() => expect(bulan).toHaveAttribute('type', 'month'));
  });

  it('daftar menampilkan tanggal mulai dan status berlaku atau terjadwal', async () => {
    pasang('prorata', [
      perubahan({ id: 'a', berlakuBulan: '2099-01', berlakuTanggal: '2099-01-15' }),
      perubahan({ id: 'b', berlakuBulan: '2020-01', berlakuTanggal: '2020-01-22' }),
      perubahan({ id: 'c', berlakuBulan: '2020-02', berlakuTanggal: null }),
    ]);
    expect(await screen.findByText('Mulai 15 Januari 2099')).toBeInTheDocument();
    expect(screen.getByText('Mulai 22 Januari 2020')).toBeInTheDocument();
    expect(screen.getByText('Mulai 2020-02')).toBeInTheDocument();
    expect(screen.getAllByText('Terjadwal')).toHaveLength(1);
    expect(screen.getAllByText('Berlaku')).toHaveLength(2);
  });

  it('bulan_berikutnya: tanggal tengah bulan terlihat mulai tanggal 1 bulan berikutnya', async () => {
    pasang('bulan_berikutnya', [perubahan({ id: 'a', berlakuBulan: '2099-01', berlakuTanggal: '2099-01-15' })]);
    expect(await screen.findByText('Mulai 1 Februari 2099')).toBeInTheDocument();
  });
});
