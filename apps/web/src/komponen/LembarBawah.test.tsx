import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LembarBawah } from './LembarBawah';

function tampil(props?: Partial<React.ComponentProps<typeof LembarBawah>>) {
  const tutup = vi.fn();
  render(
    <LembarBawah terbuka tutup={tutup} judul="Contoh" {...props}>
      <p>Isi ringkas</p>
    </LembarBawah>,
  );
  return tutup;
}

describe('LembarBawah', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('tampil saat terbuka, hilang saat tertutup', () => {
    tampil();
    expect(screen.getByRole('dialog', { name: 'Contoh' })).toBeTruthy();
    cleanup();
    render(
      <LembarBawah terbuka={false} tutup={() => {}} judul="Contoh">
        <p>Isi</p>
      </LembarBawah>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Esc menutup saat bisa ditutup', () => {
    const tutup = tampil();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Contoh' }), { key: 'Escape' });
    expect(tutup).toHaveBeenCalledTimes(1);
  });

  it('kartu terkunci: Esc dan usap diabaikan', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ height: 400 } as DOMRect);
    const tutup = tampil({ bisaDitutup: false });
    expect(screen.getByRole('region', { name: 'Contoh' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    const kepala = screen.getByTestId('lembar-kepala');
    fireEvent.pointerDown(kepala, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(kepala, { pointerId: 1, clientY: 300 });
    fireEvent.pointerUp(kepala, { pointerId: 1, clientY: 300 });
    expect(tutup).not.toHaveBeenCalled();
  });

  it('usap turun melewati ambang menutup', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ height: 400 } as DOMRect);
    const tutup = tampil();
    const kepala = screen.getByTestId('lembar-kepala');
    fireEvent.pointerDown(kepala, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(kepala, { pointerId: 1, clientY: 260 });
    fireEvent.pointerUp(kepala, { pointerId: 1, clientY: 260 });
    expect(tutup).toHaveBeenCalledTimes(1);
  });

  it('usap pendek tidak menutup', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ height: 400 } as DOMRect);
    const tutup = tampil();
    const kepala = screen.getByTestId('lembar-kepala');
    fireEvent.pointerDown(kepala, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(kepala, { pointerId: 1, clientY: 120 });
    fireEvent.pointerUp(kepala, { pointerId: 1, clientY: 120 });
    expect(tutup).not.toHaveBeenCalled();
  });

  it('ringkas-penuh: ketuk gagang dan usap naik membentang, usap turun meringkas', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ height: 400 } as DOMRect);
    const tutup = tampil({
      tinggi: 'ringkas-penuh',
      bisaDitutup: false,
      kontenPenuh: <p>Isi penuh</p>,
    });
    expect(screen.queryByText('Isi penuh')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bentangkan' }));
    expect(screen.getByText('Isi penuh')).toBeTruthy();
    const kepala = screen.getByTestId('lembar-kepala');
    fireEvent.pointerDown(kepala, { pointerId: 1, clientY: 300 });
    fireEvent.pointerMove(kepala, { pointerId: 1, clientY: 420 });
    fireEvent.pointerUp(kepala, { pointerId: 1, clientY: 420 });
    expect(screen.queryByText('Isi penuh')).toBeNull();
    expect(tutup).not.toHaveBeenCalled();
  });
});
