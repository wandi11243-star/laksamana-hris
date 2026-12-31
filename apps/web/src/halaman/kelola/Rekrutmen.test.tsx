import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rekrutmen } from './Rekrutmen';

vi.mock('./DasborRekrutmen', () => ({ DasborRekrutmenHalaman: () => <p>isi dashboard</p> }));

vi.mock('./KebutuhanRekrutmen', () => ({ KebutuhanRekrutmen: () => <p>isi permintaan</p> }));
vi.mock('./LowonganRekrutmen', () => ({ LowonganRekrutmen: () => <p>isi lowongan</p> }));
vi.mock('./LamaranRekrutmen', () => ({ LamaranRekrutmen: () => <p>isi pipeline</p> }));
vi.mock('./HalamanAnalisaCv', () => ({ HalamanAnalisaCv: () => <p>isi daftar calon</p> }));
vi.mock('./AnalisaBot', () => ({ AnalisaBot: () => <p>isi bot</p> }));
vi.mock('./DetailLamaran', () => ({ DetailLamaran: () => <p>isi detail</p> }));

afterEach(cleanup);

function Alamat() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

function buka(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Rekrutmen />
      <Alamat />
    </MemoryRouter>,
  );
}

describe('Rekrutmen', () => {
  it('has the four menus, with the old paths unchanged', () => {
    buka('/kelola/rekrutmen/kebutuhan');
    const menu = screen.getByRole('navigation', { name: 'Bagian rekrutmen' });
    const tautan = Array.from(menu.querySelectorAll('a')).map((a) => [
      a.getAttribute('aria-label') ?? a.textContent,
      a.getAttribute('href'),
    ]);
    expect(tautan).toEqual([
      ['Dashboard', '/kelola/rekrutmen/dasbor'],
      ['Pengajuan Tim', '/kelola/rekrutmen/kebutuhan'],
      ['Daftar Calon Karyawan', '/kelola/rekrutmen/arsip'],
      ['Pipeline Kandidat', '/kelola/rekrutmen/lamaran'],
    ]);
  });

  it.each([
    ['/kelola/rekrutmen/scan-cv', '/kelola/rekrutmen/arsip?tambah=unggah'],
    ['/kelola/rekrutmen/analisa-cv?tampil=unggah', '/kelola/rekrutmen/arsip?tambah=unggah'],
    ['/kelola/rekrutmen/analisa-cv?tampil=sudah', '/kelola/rekrutmen/arsip?tampil=sudah'],
  ])('sends the old path %s to the applicant list', (lama, baru) => {
    buka(lama);
    expect(screen.getByRole('status')).toHaveTextContent(baru);
    expect(screen.getByRole('heading', { level: 1, name: 'Daftar Calon Karyawan' })).toBeInTheDocument();
    expect(screen.getByText('isi daftar calon')).toBeInTheDocument();
  });

  it('opens the bot page by address only', () => {
    buka('/kelola/rekrutmen/bot');
    expect(screen.getByText('isi bot')).toBeInTheDocument();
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

});
