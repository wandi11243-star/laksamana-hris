import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ get: vi.fn(), halaman: vi.fn(), post: vi.fn(), put: vi.fn(), keluar: vi.fn(), today: { data: { bolehKelola: true, lingkup: 'semua', tgl: '2026-11-20' } } }));
vi.mock('@/lib/api', () => ({ klien: { get: mocks.get, halaman: mocks.halaman, post: mocks.post, put: mocks.put }, ApiError: class ApiError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }, sesiMati: (error: unknown) => error instanceof Error && (error as { status?: number }).status === 401, pesanError: (_code: string, message: string) => message }));
vi.mock('@/lib/today', () => ({ useToday: () => mocks.today }));
vi.mock('@/lib/auth', () => ({ useAuth: () => ({ sesi: { id: 'hr-test' }, keluar: mocks.keluar }) }));
import { ImporRosterTalenta } from './ImporRosterTalenta';

function fixture() {
  return {
    id: 'batch-1', status: 'PREVIEW', versi: 2, token: 'a'.repeat(64), tanggal_dari: '2026-12-01', tanggal_sampai: '2026-12-01',
    baris: 1, sel: 1, jumlah_isu: 3,
    isu: [
      { kode: 'KARYAWAN_BELUM_DIPETAKAN', talenta_id: 'T-1', nama: 'Dewi' },
      { kode: 'SHIFT_BELUM_DIPETAKAN', talenta_id: 'T-1' },
      { kode: 'JADWAL_BERBEDA', talenta_id: 'T-1', tanggal: '2026-12-01', default: 'KEEP', saat_ini: { t: 'PAGI', m: '08:00', s: '16:00' } },
    ],
    rows: [{ talenta_id: 'T-1', nama: 'Dewi', user_id: null, cells: [], sumber_sel: [{ tanggal: '2026-12-01', shift_sumber: 'M', mulai: '11:00', selesai: '21:00', kosong: false, status: 'KARYAWAN_BELUM_DIPETAKAN', boleh_kecualikan: true }] }],
    opsi: { karyawan: [{ id: 'u1', nama: 'Dewi', talenta_id: 'T-1', allowed_dates: [{ tanggal: '2026-12-01', divisi: 'BAR' }] }], sumber_shift: ['M'], shift: [{ kode: 'TENGAH', nama: 'Tengah', mulai: '11:00', selesai: '21:00', nonkerja: false }] },
    pemetaan: { karyawan: {}, shift: {}, pilihan: {}, kecualikan: [] }, versi_pemetaan: { 'KARYAWAN|T-1': 0, 'SHIFT|M': 1 },
  };
}
function mount(initialEntries = ['/'], client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={initialEntries}><ImporRosterTalenta /></MemoryRouter></QueryClientProvider>);
}

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.today.data = { bolehKelola: true, lingkup: 'semua', tgl: '2026-11-20' }; });

describe('ImporRosterTalenta', () => {
  it('membaca XLSX, mempertahankan konflik sebagai pilihan awal, lalu mengimpor setelah pemetaan lengkap', async () => {
    const first = fixture();
    const mapped = { ...first, jumlah_isu: 0, isu: [], pemetaan: { karyawan: { 'T-1': 'u1' }, shift: { M: 'TENGAH' }, pilihan: { 'T-1|2026-12-01': 'KEEP' }, kecualikan: [] } };
    mocks.post.mockResolvedValueOnce(first).mockResolvedValueOnce({ status: 'APPLIED', jumlah_sel: 1 });
    vi.stubGlobal('confirm', () => true);
    const afterEmployee = { ...first, jumlah_isu: 2, isu: [first.isu[1], first.isu[2]], pemetaan: { ...mapped.pemetaan, karyawan: { 'T-1': 'u1' }, pilihan: {} } };
    const afterShift = { ...first, jumlah_isu: 1, isu: [{ kode: 'JADWAL_BERBEDA', talenta_id: 'T-1', tanggal: '2026-12-01' }], pemetaan: { ...mapped.pemetaan, karyawan: { 'T-1': 'u1' }, pilihan: {} } };
    mocks.put.mockResolvedValueOnce(afterEmployee).mockResolvedValueOnce(afterShift).mockResolvedValueOnce(mapped);
    mocks.halaman.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0 } });
    mount();
    const file = new File(['synthetic xlsx'], 'jadwal-sintetis.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    expect(await screen.findByText('Jadwal sekarang: PAGI · 08:00–16:00')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cocokkan dengan karyawan'), { target: { value: 'u1' } });
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Shift Dewi 2026-12-01'), { target: { value: 'TENGAH' } });
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'Pertahankan jadwal yang ada' }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(3));
    expect(mocks.put.mock.calls[0]?.[1]).toMatchObject({ karyawan: { 'T-1': 'u1' }, versi_pemetaan: { 'KARYAWAN|T-1': 0 } });
    expect(mocks.put.mock.calls[1]?.[1]).toMatchObject({ shift: { M: 'TENGAH' }, versi_pemetaan: { 'KARYAWAN|T-1': 0, 'SHIFT|M': 1 } });
    expect(mocks.put.mock.calls[2]?.[1]).toMatchObject({ pilihan: { 'T-1|2026-12-01': 'KEEP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Impor sekarang' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(2));
    expect(mocks.post.mock.calls[1]?.[1]).toEqual({ token: 'a'.repeat(64), operation_id: 'batch-1' });
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('menolak file bukan XLSX atau lebih dari 12 MiB tanpa mengirim request', async () => {
    mount();
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [new File(['bad'], 'jadwal.csv', { type: 'text/csv' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pilih berkas .xlsx maksimal 12 MiB.');
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('memuat ulang pratinjau setelah versi pemetaan bersama ditolak dan tidak melanjutkan impor', async () => {
    const { ApiError } = await import('@/lib/api');
    mocks.post.mockResolvedValueOnce(fixture());
    mocks.put.mockRejectedValueOnce(new ApiError(409, { code: 'mapping_conflict', message: 'Pemetaan bersama berubah.' }));
    mocks.get.mockResolvedValueOnce(fixture());
    mount();
    const file = new File(['synthetic'], 'jadwal.xlsx');
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    await screen.findByRole('heading', { name: 'Dewi' });
    fireEvent.change(screen.getByLabelText('Cocokkan dengan karyawan'), { target: { value: 'u1' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Pemetaan berubah di tempat lain. Pratinjau diperbarui');
    expect(mocks.get).toHaveBeenCalledWith('/hris/kelola/roster-impor/batch-1');
    expect(mocks.post).toHaveBeenCalledTimes(1);
  });

  it('menampilkan hasil NO_CHANGES tanpa menyimpan perubahan jadwal', async () => {
    vi.stubGlobal('confirm', () => true);
    const ready = { ...fixture(), jumlah_isu: 0, isu: [], sel: 0, pemetaan: { karyawan: { 'T-1': 'u1' }, shift: { M: 'TENGAH' }, pilihan: { 'T-1|2026-12-01': 'KEEP' }, kecualikan: [] } };
    mocks.post.mockResolvedValueOnce(ready).mockResolvedValueOnce({ id: 'batch-1', status: 'NO_CHANGES', jumlah_sel: 0, simpan_id: null, idempotent: false });
    mount();
    const file = new File(['synthetic'], 'jadwal.xlsx');
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Impor sekarang' }));
    expect(await screen.findByText('Tidak ada perubahan jadwal yang perlu disimpan.')).toBeTruthy();
    expect(mocks.post.mock.calls[1]?.[1]).toEqual({ token: 'a'.repeat(64), operation_id: 'batch-1' });
  });

  it('mencoba lagi status APPLYING dengan token dan operation id yang sama', async () => {
    vi.stubGlobal('confirm', () => true);
    const ready = { ...fixture(), jumlah_isu: 0, isu: [], pemetaan: { karyawan: { 'T-1': 'u1' }, shift: { M: 'TENGAH' }, pilihan: { 'T-1|2026-12-01': 'REPLACE' }, kecualikan: [] } };
    mocks.get.mockResolvedValueOnce({ id: 'batch-1', status: 'APPLYING', tanggal_dari: '2026-12-01', tanggal_sampai: '2026-12-01', jumlah_sel: 1, sel: [], can_recover: true, recovery: { token: 'a'.repeat(64), operation_id: 'batch-1' } });
    mocks.halaman.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0 } });
    mount();
    const file = new File(['synthetic'], 'jadwal.xlsx');
    mocks.post.mockResolvedValueOnce(ready).mockRejectedValueOnce(new Error('koneksi terputus')).mockResolvedValueOnce({ id: 'batch-1', status: 'APPLIED', jumlah_sel: 1 });
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Impor sekarang' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lanjutkan pemulihan impor' }));
    await screen.findByText('1 perubahan jadwal berhasil diimpor dan langsung berlaku.');
    expect(mocks.post.mock.calls.slice(1, 3).map((call) => call[1])).toEqual([
      { token: 'a'.repeat(64), operation_id: 'batch-1' },
      { token: 'a'.repeat(64), operation_id: 'batch-1' },
    ]);
  });

  it('menolak pembatalan saat jadwal hasil impor sudah berubah', async () => {
    vi.stubGlobal('confirm', () => true);
    const { ApiError } = await import('@/lib/api');
    mocks.halaman.mockResolvedValue({ data: [{ id: 'batch-1', tanggal_dari: '2026-12-01', tanggal_sampai: '2026-12-01', status: 'APPLIED', actor_name: 'Admin QA', created_at: '2026-12-01T00:00:00Z' }], meta: { page: 1, per_page: 20, total: 1 } });
    mocks.post.mockRejectedValueOnce(new ApiError(409, { code: 'undo_needs_review', message: 'Jadwal sudah berubah.' }));
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Riwayat impor' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Batalkan seluruh impor' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Jadwal sudah berubah setelah impor. Pembatalan otomatis dihentikan');
    expect(mocks.post).toHaveBeenCalledWith('/hris/kelola/roster-impor/batch-1/batal', {});
  });

  it('menghentikan akses untuk HR yang hanya tercatat di daftar HR', () => {
    mocks.today.data = { bolehKelola: false, lingkup: 'semua', tgl: '2026-11-20' };
    mount();
    expect(screen.getByText('Akses impor roster hanya tersedia untuk Admin HRIS dan Kepala Divisi.')).toBeTruthy();
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it('membolehkan Kepala Divisi membuka importer', () => {
    mocks.today.data = { bolehKelola: false, lingkup: 'divisi', tgl: '2026-11-20' };
    mount();
    expect(screen.getByRole('heading', { name: 'Impor Talenta' })).toBeTruthy();
    expect(screen.getByLabelText('File XLSX')).toBeTruthy();
  });

  it('mengakhiri sesi saat pemuatan riwayat ditolak 401', async () => {
    const { ApiError } = await import('@/lib/api');
    mocks.halaman.mockRejectedValueOnce(new ApiError(401, { code: 'unauthenticated', message: 'Expired' }));
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Riwayat impor' }));
    await waitFor(() => expect(mocks.keluar).toHaveBeenCalledOnce());
  });

  it('mengakhiri sesi saat penyimpanan pemetaan ditolak 401', async () => {
    const { ApiError } = await import('@/lib/api');
    mocks.post.mockResolvedValueOnce(fixture());
    mocks.put.mockRejectedValueOnce(new ApiError(401, { code: 'unauthenticated', message: 'Expired' }));
    mount();
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [new File(['synthetic'], 'jadwal.xlsx')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    fireEvent.change(await screen.findByLabelText('Cocokkan dengan karyawan'), { target: { value: 'u1' } });
    await waitFor(() => expect(mocks.keluar).toHaveBeenCalledOnce());
  });

  it('mengakhiri sesi saat commit impor ditolak 401', async () => {
    const { ApiError } = await import('@/lib/api');
    vi.stubGlobal('confirm', () => true);
    mocks.post.mockResolvedValueOnce({ ...fixture(), jumlah_isu: 0, isu: [] }).mockRejectedValueOnce(new ApiError(401, { code: 'unauthenticated', message: 'Expired' }));
    mount();
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [new File(['synthetic'], 'jadwal.xlsx')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Impor sekarang' }));
    await waitFor(() => expect(mocks.keluar).toHaveBeenCalledOnce());
  });

  it('memuat kredensial pemulihan dari detail batch pada deep link', async () => {
    mocks.get.mockResolvedValueOnce({ id: 'batch-recovery', status: 'APPLYING', tanggal_dari: '2026-12-01', tanggal_sampai: '2026-12-01', jumlah_sel: 1, sel: [], can_recover: true, recovery: { token: 'recover-token', operation_id: 'op-stored' } });
    mocks.post.mockResolvedValueOnce({ status: 'APPLIED', jumlah_sel: 1 });
    mount(['/kelola/roster/impor?batch=batch-recovery']);
    fireEvent.click(await screen.findByRole('button', { name: 'Lanjutkan pemulihan impor' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/hris/kelola/roster-impor/batch-recovery/impor', { token: 'recover-token', operation_id: 'op-stored' }));
  });

  it('menginvalidasi query Roster dan jadwal yang dipakai setelah impor', async () => {
    vi.stubGlobal('confirm', () => true);
    mocks.post.mockResolvedValueOnce({ ...fixture(), jumlah_isu: 0, isu: [] }).mockResolvedValueOnce({ status: 'APPLIED', jumlah_sel: 1 });
    mocks.halaman.mockResolvedValue({ data: [], meta: { page: 1, per_page: 20, total: 0 } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const keys = [
      ['roster', '2026-12', 'bar'], ['roster-ringkasan', '2026-12'], ['roster-rekap', '2026-12', 'bar'],
      ['roster-selisih', '2026-12', 'bar'], ['roster-aktivitas-terbaru', '2026-12', 'bar'], ['roster-aktivitas', '2026-12'],
      ['roster-aktivitas-detail', 'save-1'], ['roster-tim', '2026-12-01', '2026-12-31', 'bar'],
      ['jadwal-saya', '2026-12-03', '2026-12-03'], ['jadwal-ringkas', '2026-12-03', '2026-12-04'], ['today'], ['dw-rentang', '2026-12'],
    ];
    for (const key of keys) client.setQueryData(key, {});
    mount(['/'], client);
    fireEvent.change(screen.getByLabelText('File XLSX'), { target: { files: [new File(['synthetic'], 'jadwal.xlsx')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Buat pratinjau' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Impor sekarang' }));
    await waitFor(() => expect(client.getQueryState(['roster', '2026-12', 'bar'])?.isInvalidated).toBe(true));
    for (const key of keys.slice(1, 11)) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryState(['dw-rentang', '2026-12'])?.isInvalidated).toBe(false);
  });
});
