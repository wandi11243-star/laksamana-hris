import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KonfirmasiBuang, useTanyaBuang } from './KonfirmasiBuang';
import { LembarBawah } from './LembarBawah';

// Issue #349: center-modal guard. X/Escape with a dirty draft asks first,
// Lanjut keeps values, Buang closes without writing, submitting blocks all
// close paths. Breakpoint layout itself is CSS and covered by walkthrough.

function GuardHarness({ kotor = true, sibuk = false }: { kotor?: boolean; sibuk?: boolean }) {
  const tutup = () => {
    panggilan += 1;
  };
  const cegah = useTanyaBuang(true, kotor, sibuk, tutup);
  return (
    <LembarBawah pusat ukuran="ringkas" sibuk={sibuk} terbuka tutup={cegah.mintaTutup} judul="Contoh pusat">
      <p>Isi</p>
      {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
    </LembarBawah>
  );
}

let panggilan = 0;

function tutupTerakhir(): number {
  return panggilan;
}

describe('KonfirmasiBuang dan modal pusat', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('panel pusat memakai lebar ringkas dan tombol X', () => {
    panggilan = 0;
    render(<GuardHarness kotor={false} />);
    const dialog = screen.getByRole('dialog', { name: 'Contoh pusat' });
    expect(dialog.classList.contains('lembar-pusat')).toBe(true);
    expect(dialog.classList.contains('lembar-pusat-ringkas')).toBe(true);
    expect(screen.getByRole('button', { name: 'Tutup' })).toBeTruthy();
    expect(screen.queryByText('Bentangkan')).toBeNull();
  });

  it('X pada draft kotor menampilkan guard, Lanjut mempertahankan nilai', () => {
    panggilan = 0;
    render(<GuardHarness kotor />);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(screen.getByRole('alertdialog', { name: 'Buang perubahan?' })).toBeTruthy();
    expect(tutupTerakhir()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Lanjut mengedit' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText('Isi')).toBeTruthy();
    expect(tutupTerakhir()).toBe(0);
  });

  it('Buang perubahan menutup tanpa menulis', () => {
    panggilan = 0;
    render(<GuardHarness kotor />);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    fireEvent.click(screen.getByRole('button', { name: 'Buang perubahan' }));
    expect(tutupTerakhir()).toBe(1);
  });

  it('menghapus konfirmasi saat draft kembali bersih', () => {
    panggilan = 0;
    const { rerender } = render(<GuardHarness kotor />);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    rerender(<GuardHarness kotor={false} />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('kembali ke awal lalu tutup dianggap bersih', () => {
    panggilan = 0;
    render(<GuardHarness kotor={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(tutupTerakhir()).toBe(1);
  });

  it('submitting menghalangi X dan Escape', () => {
    panggilan = 0;
    render(<GuardHarness kotor sibuk />);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(tutupTerakhir()).toBe(0);
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Contoh pusat' }), { key: 'Escape' });
    expect(tutupTerakhir()).toBe(0);
    expect(screen.getByRole('button', { name: 'Tutup' }).hasAttribute('disabled')).toBe(true);
  });

  it('guard yang sudah terbuka tidak dapat membuang saat request mulai berjalan', () => {
    panggilan = 0;
    const { rerender } = render(<GuardHarness kotor />);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    rerender(<GuardHarness kotor sibuk />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(tutupTerakhir()).toBe(0);
  });
});
