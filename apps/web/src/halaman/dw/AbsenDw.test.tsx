import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hariIniWib } from '../../lib/tanggal-wib';
import { AbsenDw } from './AbsenDw';

let today: { isPending: boolean; isError?: boolean; data?: Record<string, unknown> } = { isPending: false };
vi.mock('../../lib/today', () => ({ useToday: () => ({ refetch: vi.fn(), ...today }) }));
// The punch flow is the crew's own screen; here it only has to be reached.
vi.mock('../Absen', () => ({ Absen: () => <p>Alur absen kru</p> }));

const ajuan = (id: string, mulai: string, absen: unknown, hadir = '') => ({
  id, tgl: '2026-12-02', mulai, selesai: '23:00', divisi: 'floor', posisi: 'Waiter/Waitress', status: 'DISETUJUI', catatan: '',
  hadir, hadir_nota: '', hadir_sumber: absen ? 'ABSEN' : '', absen,
});
const AKTIF = { aktif: true, alasan: '', mulai: '2026-12-01' };

function tampil(url = '/absen') {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[url]}><AbsenDw /></MemoryRouter></QueryClientProvider>);
}

afterEach(cleanup);

describe('Absen DW', () => {
  it('belum masuk: menampilkan shift dan tombol Absen masuk', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '10:00', null)] } };
    tampil();
    expect(screen.getByText('10:00–23:00')).toBeTruthy();
    expect(screen.getByText('Belum masuk')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Absen masuk/ })).toHaveAttribute('href', '/absen?arah=masuk');
  });

  it('wajah belum terdaftar: kartu Daftar wajah menggantikan tombol Absen masuk', () => {
    today = { isPending: false, data: { wajahTerdaftar: false, absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '10:00', null)] } };
    tampil();
    expect(screen.getByText('Daftarkan wajah dulu sebelum absen.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Daftar wajah/ })).toHaveAttribute('href', '/daftar-wajah');
    expect(screen.queryByRole('link', { name: /Absen masuk/ })).toBeNull();
  });

  it('sudah masuk: jam masuk tampil dan tombolnya jadi Absen pulang', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '10:00', { masuk: '10:05', pulang: null, lupa_pulang: false, masuk_status: 'VALID' }, 'TELAT')] } };
    tampil();
    expect(screen.getByText('Masuk 10:05')).toBeTruthy();
    expect(screen.getByText('Telat')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Absen pulang/ })).toHaveAttribute('href', '/absen?arah=pulang');
  });

  it('sudah pulang: tidak ada tombol, hanya keterangan selesai', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '10:00', { masuk: '10:00', pulang: '18:00', lupa_pulang: false, masuk_status: 'VALID' }, 'HADIR')] } };
    tampil();
    expect(screen.getByText('Sudah pulang')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Absen/ })).toBeNull();
    expect(screen.getByText('Absen hari ini sudah selesai.')).toBeTruthy();
  });

  it('belum aktif: pesan dengan tanggal mulai, tanpa tombol', () => {
    today = { isPending: false, data: { absen_dw: { aktif: false, alasan: 'belum_aktif', mulai: '2026-12-01' }, ajuan_hari_ini: [ajuan('a', '10:00', null)] } };
    tampil();
    expect(screen.getByText('Absen DW mulai 1 Desember 2026.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Absen masuk/ })).toBeNull();
  });

  it('tanpa shift hari ini: menjelaskan absen dicek HRD dan alasan wajib', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [] } };
    tampil();
    expect(screen.getByText('Tidak ada shift hari ini.')).toBeTruthy();
    expect(screen.getByText(/Kamu tetap bisa absen.*diajukan ke HRD/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Absen masuk/ })).toBeTruthy();
  });

  it('?arah= membuka alur absen yang sama dengan kru', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [] } };
    tampil('/absen?arah=masuk');
    expect(screen.getByText('Alur absen kru')).toBeTruthy();
  });

  it('tanpa shift tapi sudah absen masuk: menunggu disahkan HRD dan tombol pulang', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [], dadakan: [{ tgl: hariIniWib(), masuk: '09:10', pulang: null, status: 'MENUNGGU', catatan: '' }] } };
    tampil();
    expect(screen.getByText('Menunggu disahkan HRD')).toBeTruthy();
    expect(screen.getByText('Masuk 09:10')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Absen pulang/ })).toHaveAttribute('href', '/absen?arah=pulang');
  });

  it('tanpa shift dan sudah pulang: selesai, tanpa tombol', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [], dadakan: [{ tgl: hariIniWib(), masuk: '09:10', pulang: '15:00', status: 'MENUNGGU', catatan: '' }] } };
    tampil();
    expect(screen.getByText('Menunggu disahkan HRD')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Absen/ })).toBeNull();
    expect(screen.getByText('Absen hari ini sudah selesai.')).toBeTruthy();
  });

  it('shift dibuat setelah absen: absen yang menunggu tetap dihitung dan tombolnya Absen pulang', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '09:00', null)], dadakan: [{ tgl: hariIniWib(), masuk: '09:10', pulang: null, status: 'MENUNGGU', catatan: '' }] } };
    tampil();
    expect(screen.getByText('Absen sebelum shift dibuat')).toBeTruthy();
    expect(screen.getByText('09:00–23:00')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Absen pulang/ })).toHaveAttribute('href', '/absen?arah=pulang');
    expect(screen.queryByRole('link', { name: /Absen masuk/ })).toBeNull();
  });

  it('shift dibuat setelah absen masuk dan pulang: selesai, kecuali masih ada shift kedua', () => {
    const dadakan = [{ tgl: hariIniWib(), masuk: '09:10', pulang: '15:00', status: 'MENUNGGU', catatan: '' }];
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '09:00', null)], dadakan } };
    tampil();
    expect(screen.getByText('Absen hari ini sudah selesai.')).toBeTruthy();
    cleanup();
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [ajuan('a', '09:00', null), ajuan('b', '18:00', null)], dadakan } };
    tampil();
    expect(screen.getByRole('link', { name: /Absen masuk/ })).toBeTruthy();
  });

  it('ditolak: tidak dibayar dan catatan HRD tampil', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [], dadakan: [{ tgl: hariIniWib(), masuk: '09:10', pulang: '15:00', status: 'DITOLAK', catatan: 'Tidak ada permintaan' }] } };
    tampil();
    expect(screen.getByText('Ditolak')).toBeTruthy();
    expect(screen.getByText(/Tidak dibayar\. Tidak ada permintaan/)).toBeTruthy();
  });

  it('dadakan hari lain tidak dianggap absen hari ini', () => {
    today = { isPending: false, data: { absen_dw: AKTIF, ajuan_hari_ini: [], dadakan: [{ tgl: '2020-01-01', masuk: '09:10', pulang: null, status: 'MENUNGGU', catatan: '' }] } };
    tampil();
    expect(screen.queryByText('Menunggu disahkan HRD')).toBeNull();
    expect(screen.getByRole('link', { name: /Absen masuk/ })).toBeTruthy();
  });
});
