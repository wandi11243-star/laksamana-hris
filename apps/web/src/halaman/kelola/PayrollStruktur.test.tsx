import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PayrollStruktur } from './PayrollStruktur';
import { PenyediaAuth } from '../../lib/auth';
import { ambilStruktur } from '../../lib/payroll-store/simpan';

// Brief verbatim assertions, disambiguated: the tax/BPJS matrix checkboxes
// also contain "jabatan", so /jabatan/i alone matches several labels.
function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <PayrollStruktur />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.removeItem('hris_payroll_v1');
  localStorage.removeItem('hris_payroll_meta_v1');
});

afterEach(() => {
  cleanup();
});

describe('PayrollStruktur', () => {
  it('tampilkan form pokok + tunjangan rinci', () => {
    tampil();
    expect(screen.getByLabelText(/gaji pokok/i)).toBeTruthy();
    expect(screen.getByLabelText(/tunjangan jabatan/i)).toBeTruthy();
  });

  it('mulai dari dummy Rp 3jt dan matriks pajak/BPJS semua aktif', () => {
    tampil();
    expect(screen.getByLabelText(/gaji pokok/i)).toHaveValue(3000000);
    for (const nama of ['Jabatan kena pajak', 'Jabatan kena BPJS', 'Transport kena pajak', 'Transport kena BPJS', 'Makan kena pajak', 'Makan kena BPJS', 'Kehadiran kena pajak', 'Kehadiran kena BPJS']) {
      expect(screen.getByRole('checkbox', { name: nama })).toBeChecked();
    }
  });

  it('menampilkan status probation dan preview bersih', async () => {
    tampil();
    expect(screen.getByLabelText(/status karyawan/i)).toBeTruthy();
    expect((await screen.findAllByText(/perkiraan bersih/i)).length).toBeGreaterThan(0);
  });

  it('menyimpan struktur dan menampilkan sukses', async () => {
    tampil();
    fireEvent.change(screen.getByLabelText(/id karyawan/i), { target: { value: 'u9' } });
    fireEvent.change(screen.getByLabelText(/gaji pokok/i), { target: { value: '3200000' } });
    fireEvent.click(screen.getAllByRole('button', { name: /simpan struktur/i })[0]!);
    expect(await screen.findByRole('status')).toHaveTextContent(/tersimpan/i);
    expect(ambilStruktur('u9').pokok).toBe(3200000);
  });

  it('menolak nominal negatif tanpa menyimpan', async () => {
    tampil();
    fireEvent.change(screen.getByLabelText(/id karyawan/i), { target: { value: 'u9' } });
    fireEvent.change(screen.getByLabelText(/tunjangan transport/i), { target: { value: '-500' } });
    fireEvent.click(screen.getAllByRole('button', { name: /simpan struktur/i })[0]!);
    expect(await screen.findByRole('alert')).toHaveTextContent(/negatif/i);
    expect(ambilStruktur('u9').tunjanganTransport.nilai).toBe(0);
  });

  it('preview ikut berubah saat tunjangan diubah', async () => {
    tampil();
    const sebelum = (await screen.findByTestId('preview-thp')).textContent;
    fireEvent.change(screen.getByLabelText(/tunjangan jabatan/i), { target: { value: '1000000' } });
    await waitFor(() => {
      expect(screen.getByTestId('preview-thp').textContent).not.toBe(sebelum);
    });
  });
});
