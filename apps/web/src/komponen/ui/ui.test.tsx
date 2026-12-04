import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DialogFoto } from '../DialogFoto';
import { Button } from './button';
import { Card } from './card';
import { Checkbox } from './checkbox';
import { Dialog, DialogClose, DialogTitle } from './dialog';

describe('komponen/ui', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('Button: onClick dan disabled dipetakan ke onPress/isDisabled', () => {
    const klik = vi.fn();
    const { rerender } = render(<Button onClick={klik}>Simpan</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(klik).toHaveBeenCalledTimes(1);
    rerender(<Button onClick={klik} disabled>Simpan</Button>);
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(klik).toHaveBeenCalledTimes(1);
  });

  it('Button asChild menata anaknya tanpa membungkus', () => {
    render(
      <Button asChild variant="outline" className="w-full">
        <a href="/x">Lanjut</a>
      </Button>,
    );
    const tautan = screen.getByRole('link', { name: 'Lanjut' });
    expect(tautan.classList.contains('tombol')).toBe(true);
    expect(tautan.classList.contains('w-full')).toBe(true);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('Card asChild memakai elemen anak', () => {
    render(
      <Card asChild>
        <p role="status" className="text-sm">Kosong.</p>
      </Card>,
    );
    const p = screen.getByRole('status');
    expect(p.tagName).toBe('P');
    expect(p.className).toContain('rounded-panel');
    expect(p.className).toContain('text-sm');
  });

  it('Checkbox: label dari anak, onChange membawa boolean', () => {
    const ubah = vi.fn();
    render(<Checkbox isSelected={false} onChange={ubah}>Aktif</Checkbox>);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Aktif' }));
    expect(ubah).toHaveBeenCalledWith(true);
  });

  it('Dialog: bernama dari judul, Escape menutup lewat onOpenChange', () => {
    const ubah = vi.fn();
    render(
      <Dialog isOpen onOpenChange={ubah}>
        <DialogTitle>Putuskan pengajuan</DialogTitle>
        <DialogClose>Batal</DialogClose>
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Putuskan pengajuan' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(ubah).toHaveBeenCalledWith(false);
  });

  it('Dialog: tombol Batal (slot close) menutup', () => {
    const ubah = vi.fn();
    render(
      <Dialog isOpen onOpenChange={ubah} tombolTutup={false}>
        <DialogTitle>Judul</DialogTitle>
        <DialogClose>Batal</DialogClose>
      </Dialog>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(ubah).toHaveBeenCalledWith(false);
  });

  it('DialogFoto: tertutup saat foto null, bernama saat terbuka', () => {
    const tutup = vi.fn();
    const { rerender } = render(<DialogFoto foto={null} alt="Foto absen" tutup={tutup} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<DialogFoto foto={{ url: 'blob:x', nama: 'Andi' }} alt="Foto absen" tutup={tutup} />);
    expect(screen.getByRole('dialog', { name: 'Foto Andi' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Foto absen Andi' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tutup foto' }));
    expect(tutup).toHaveBeenCalledTimes(1);
  });
});
