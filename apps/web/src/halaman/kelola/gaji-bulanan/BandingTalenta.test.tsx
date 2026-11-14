import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BandingTalenta } from './BandingTalenta';
import type { BarisRun } from '../../../lib/payroll-api';

// Fake people only. The comparison runs in the browser; the fetch spy proves
// that picking a file never reaches the network.
const orang = (kru: string, nama: string, thp: number) => ({ kru, nama, slip: { thp } }) as unknown as BarisRun;

const RUN = [orang('u1', 'Kru Satu', 3000000), orang('u2', 'Kru Dua', 4000000), orang('u3', 'Kru Tiga', 2500000)];

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
  global.fetch = fetchSpy as never;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function pilih(isi: string, baris = RUN, nama = 'talenta.csv') {
  render(<BandingTalenta bulan="2026-10" baris={baris} />);
  const input = screen.getByLabelText('Berkas CSV Talenta') as HTMLInputElement;
  const berkas = new File([isi], nama, { type: 'text/csv' });
  fireEvent.change(input, { target: { files: [berkas] } });
}

const angka = (label: string) =>
  screen.getAllByText(label).find((e) => e.tagName === 'DT')?.parentElement?.querySelector('dd')?.textContent;

describe('BandingTalenta', () => {
  it('semua cocok: ringkasan, tabel dan tanpa panggilan jaringan', async () => {
    await pilih('nama,thp\nKru Satu,3000000\nKru Dua,4000000\nKru Tiga,2500000');
    expect(await screen.findByText('Semua cocok')).toBeTruthy();
    expect(angka('Cocok')).toBe('3');
    expect(angka('Selisih')).toBe('0');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('menyatakan di layar bahwa berkas tidak dikirim', () => {
    render(<BandingTalenta bulan="2026-10" baris={RUN} />);
    expect(screen.getByText(/tidak dikirim ke server/)).toBeTruthy();
  });

  it('selisih Rp100 atau lebih gagal, 99 masih cocok', async () => {
    await pilih('nama,thp\nKru Satu,3000099\nKru Dua,4000100\nKru Tiga,2500000');
    expect(await screen.findByText('Ada yang tidak cocok')).toBeTruthy();
    expect(angka('Cocok')).toBe('2');
    expect(angka('Selisih')).toBe('1');
    const tabel = screen.getByRole('table');
    const baris = within(tabel).getByRole('row', { name: /Kru Dua/ });
    expect(within(baris).getByText('Selisih')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('orang yang hanya ada di satu sisi dihitung dua arah', async () => {
    await pilih('nama,thp\nKru Satu,3000000\nKru Dua,4000000\nOrang Asing,1000000');
    await screen.findByText('Ada yang tidak cocok');
    expect(angka('Ada di Talenta saja')).toBe('1');
    expect(angka('Ada di run saja')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: /Hanya di run/ }));
    expect(within(screen.getByRole('table')).getByText('Kru Tiga')).toBeTruthy();
    expect(within(screen.getByRole('table')).queryByText('Orang Asing')).toBeNull();
  });

  it('berkas titik koma dijelaskan, bukan dibaca nol', async () => {
    await pilih('nama;thp\nKru Satu;3000000');
    expect(await screen.findByRole('alert')).toHaveTextContent(/titik koma.*simpan ulang sebagai CSV/);
    expect(screen.queryByText('Semua cocok')).toBeNull();
  });

  it('berkas kosong dan berkas tanpa baris terbaca diberi pesan jelas', async () => {
    await pilih('   \n');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Berkas kosong/);
    cleanup();
    await pilih('Kru Satu\nKru Dua');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Tidak ada baris yang terbaca/);
  });

  it('header Inggris dilewati dan diberi tahu', async () => {
    await pilih('Employee Name,Net Pay\nKru Satu,3000000\nKru Dua,4000000\nKru Tiga,2500000');
    expect(await screen.findByText('Semua cocok')).toBeTruthy();
    expect(screen.getByText(/1 baris dilewati/)).toBeTruthy();
  });

  it('nama kembar diperingatkan', async () => {
    await pilih('nama,thp\nKru Satu,3000000\nkru satu,3000000\nKru Dua,4000000\nKru Tiga,2500000');
    expect(await screen.findByText(/Nama kembar dibaca sebagai satu orang.*Kru Satu/)).toBeTruthy();
  });

  it('filter chip menyaring tabel', async () => {
    await pilih('nama,thp\nKru Satu,3000000\nKru Dua,4500000\nKru Tiga,2500000');
    await screen.findByText('Ada yang tidak cocok');
    fireEvent.click(screen.getByRole('button', { name: /^Selisih \(1\)/ }));
    const tabel = screen.getByRole('table');
    expect(within(tabel).queryByText('Kru Satu')).toBeNull();
    expect(within(tabel).getByText('Kru Dua')).toBeTruthy();
  });

  it('unduh hasil membuat CSV di browser tanpa jaringan', async () => {
    const buat = vi.fn(() => 'blob:uji');
    URL.createObjectURL = buat as never;
    URL.revokeObjectURL = vi.fn();
    await pilih('nama,thp\nKru Satu,3000000\nKru Dua,4000000\nKru Tiga,2500000');
    fireEvent.click(await screen.findByRole('button', { name: /Unduh hasil CSV/ }));
    await waitFor(() => expect(buat).toHaveBeenCalledTimes(1));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
