import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { Panduan } from './Panduan';
import { DAFTAR_BAB } from './data';

function renderPanduan(rute = '/panduan') {
  return render(
    <PenyediaAuth>
      <MemoryRouter initialEntries={[rute]}>
        <Routes>
          <Route path="/panduan" element={<Panduan />} />
          <Route path="/panduan/:bab" element={<Panduan />} />
          <Route path="/masuk" element={<div>Halaman Masuk</div>} />
        </Routes>
      </MemoryRouter>
    </PenyediaAuth>,
  );
}

describe('Panduan HRIS publik', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('dapat dibuka tanpa login dan menampilkan seluruh 9 bab', () => {
    window.scrollTo = vi.fn();
    renderPanduan('/panduan');
    expect(screen.getByRole('heading', { name: /Panduan Lengkap Laksamana HRIS/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Masuk HRIS/i })).toHaveAttribute('href', '/masuk');
    expect(DAFTAR_BAB).toHaveLength(9);
    for (const bab of DAFTAR_BAB) {
      expect(screen.getAllByText(bab.judul).length).toBeGreaterThan(0);
    }
  });

  it('membuka bab tertentu lewat URL /panduan/:bab beserta alur dan gambar', () => {
    window.scrollTo = vi.fn();
    renderPanduan('/panduan/rekrutmen');
    expect(screen.getByRole('heading', { name: 'Rekrutmen (Start to Finish)' })).toBeInTheDocument();
    expect(screen.getByText('Alur End-to-End Rekrutmen (7 Tahap)')).toBeInTheDocument();

    const tombolPerbesar = screen.getByRole('button', { name: /Perbesar gambar Permintaan Tenaga/i });
    fireEvent.click(tombolPerbesar);
    expect(screen.getByRole('dialog', { name: /Pratinjau Permintaan Tenaga/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tutup pratinjau gambar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('menyaring bab berdasarkan peran dan mencari topik lintas bab', () => {
    window.scrollTo = vi.fn();
    renderPanduan('/panduan');

    fireEvent.click(screen.getByRole('button', { name: 'Pekerja Harian (DW)' }));
    expect(screen.queryByText('Rekrutmen (Start to Finish)')).not.toBeInTheDocument();
    expect(screen.getByText('Absensi & Kehadiran')).toBeInTheDocument();

    const kotakCari = screen.getAllByPlaceholderText(/Cari fitur/i)[0]!;
    fireEvent.change(kotakCari, { target: { value: 'lupa PIN' } });
    expect(screen.getByRole('heading', { name: 'Hasil pencarian' })).toBeInTheDocument();
    expect(screen.getByText('FAQ & Pemecahan Masalah Harian')).toBeInTheDocument();
  });
});
