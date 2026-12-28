import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rekrutmen } from './Rekrutmen';

vi.mock('./DasborRekrutmen', () => ({ DasborRekrutmenHalaman: () => <p>isi dashboard</p> }));

vi.mock('./KebutuhanRekrutmen', () => ({ KebutuhanRekrutmen: () => <p>isi permintaan</p> }));
vi.mock('./LowonganRekrutmen', () => ({ LowonganRekrutmen: () => <p>isi lowongan</p> }));
vi.mock('./LamaranRekrutmen', () => ({ LamaranRekrutmen: () => <p>isi pipeline</p> }));
vi.mock('./ArsipKandidat', () => ({ ArsipKandidat: () => <p>isi semua kandidat</p> }));
vi.mock('./BufferKaryawan', () => ({ BufferKaryawan: () => <p>isi buffer</p> }));
vi.mock('./ScanCv', () => ({ ScanCv: () => <p>isi scan cv</p> }));
vi.mock('./DetailLamaran', () => ({ DetailLamaran: () => <p>isi detail</p> }));

afterEach(cleanup);

function buka(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Rekrutmen />
    </MemoryRouter>,
  );
}

describe('Rekrutmen', () => {
  it('has the five menus, with the old paths unchanged', () => {
    buka('/kelola/rekrutmen/kebutuhan');
    const menu = screen.getByRole('navigation', { name: 'Bagian rekrutmen' });
    const tautan = Array.from(menu.querySelectorAll('a')).map((a) => [
      a.getAttribute('aria-label') ?? a.textContent,
      a.getAttribute('href'),
    ]);
    expect(tautan).toEqual([
      ['Dashboard', '/kelola/rekrutmen/dasbor'],
      ['Pengajuan Tim', '/kelola/rekrutmen/kebutuhan'],
      ['Pipeline Kandidat', '/kelola/rekrutmen/lamaran'],
      ['Buffer Karyawan', '/kelola/rekrutmen/arsip'],
      ['Input & Scan CV', '/kelola/rekrutmen/scan-cv'],
    ]);
  });

  it('opens Input & Scan CV with Isi manual as its only add button', () => {
    buka('/kelola/rekrutmen/scan-cv');
    expect(screen.getByRole('heading', { level: 1, name: 'Input & Scan CV' })).toBeInTheDocument();
    expect(screen.getByText('isi scan cv')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Isi manual' })).toHaveAttribute('href', '/kelola/rekrutmen/lamaran?tambah=1');
    expect(screen.queryByRole('link', { name: /Buka lowongan|Tambah lamaran/ })).not.toBeInTheDocument();
  });

  it('lands on the Dashboard from the bare path', () => {
    buka('/kelola/rekrutmen');
    expect(screen.getByText('isi dashboard')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard Rekrutmen' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Buka lowongan|Tambah lamaran/ })).not.toBeInTheDocument();
  });

  it('shows Permintaan under Pengajuan Tim with the switch', () => {
    buka('/kelola/rekrutmen/kebutuhan');
    expect(screen.getByRole('heading', { level: 1, name: 'Pengajuan Tim' })).toBeInTheDocument();
    expect(screen.getByText('isi permintaan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Permintaan' })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps Pengajuan Tim lit while Lowongan is open', () => {
    buka('/kelola/rekrutmen/lowongan');
    expect(screen.getByText('isi lowongan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pengajuan Tim' }).className).toMatch(/bg-gold-soft/);
    expect(screen.getByRole('link', { name: 'Lowongan' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the switch only under Pengajuan Tim', () => {
    buka('/kelola/rekrutmen/lamaran');
    expect(screen.getByText('isi pipeline')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Bagian pengajuan tim' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Pipeline Kandidat' })).toBeInTheDocument();
  });

  it('opens the ready-to-call list first and switches to all candidates', () => {
    buka('/kelola/rekrutmen/arsip');
    expect(screen.getByRole('button', { name: 'Siap dipanggil' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Semua kandidat' }));
    expect(screen.getByText('isi semua kandidat')).toBeInTheDocument();
    expect(screen.queryByText('isi buffer')).not.toBeInTheDocument();
  });

  it('opens all candidates straight from a Buffer link', () => {
    buka('/kelola/rekrutmen/arsip?tampil=semua&kandidat=k1');
    expect(screen.getByText('isi semua kandidat')).toBeInTheDocument();
  });

  it('names the archive page Buffer Karyawan', () => {
    buka('/kelola/rekrutmen/arsip');
    expect(screen.getByText('isi buffer')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Buffer Karyawan' })).toBeInTheDocument();
  });
});
