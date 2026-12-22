import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MS_PENGAMAN_LEMBAR } from '../lib/gerak';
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
    vi.useRealTimers();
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

  it.each([
    [true, 1],
    [false, 0],
  ])('klik latar dengan tutupLuar=%s memanggil tutup %i kali', (tutupLuar, kali) => {
    const tutup = tampil({ tutupLuar });
    const dialog = screen.getByRole('dialog', { name: 'Contoh' });
    const latar = dialog.closest('.lembar-luar')!;
    fireEvent.pointerDown(dialog);
    fireEvent.click(latar);
    expect(tutup).not.toHaveBeenCalled();
    fireEvent.pointerDown(latar);
    fireEvent.click(latar);
    expect(tutup).toHaveBeenCalledTimes(kali);
  });

  it('lembar di dalam lembar: yang tertutup tidak ikut tampil', () => {
    render(
      <LembarBawah terbuka tutup={() => {}} judul="Luar">
        <LembarBawah terbuka={false} tutup={() => {}} judul="Dalam">
          <p>Isi dalam</p>
        </LembarBawah>
      </LembarBawah>,
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.queryByText('Isi dalam')).toBeNull();
  });

  it('Esc menutup saat bisa ditutup', () => {
    const tutup = tampil();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Contoh' }), { key: 'Escape' });
    expect(tutup).toHaveBeenCalledTimes(1);
  });

  it('drawer kru mempertahankan header tanpa baris modal Kelola', () => {
    tampil({ sisi: 'kanan' });
    const kepala = screen.getByTestId('lembar-kepala');
    expect(kepala.querySelector('.lembar-judul-baris')).toBeNull();
    expect(kepala.querySelector('.lembar-gagang')).not.toBeNull();
  });

  it('modal Kelola tetap menyediakan gagang bottom sheet untuk CSS ponsel', () => {
    tampil({ pusat: true });
    expect(screen.getByTestId('lembar-kepala').querySelector('.lembar-gagang')).not.toBeNull();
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

  it('tutup meng-unmount tanpa animasi ganda (exit milik RAC)', () => {
    const tutup = vi.fn();
    const { rerender } = render(
      <LembarBawah terbuka tutup={tutup} judul="Contoh">
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    expect(screen.getByRole('dialog', { name: 'Contoh' })).toBeTruthy();
    rerender(
      <LembarBawah terbuka={false} tutup={tutup} judul="Contoh">
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    // jsdom tanpa frame CSS: RAC langsung unmount, tanpa kelas keluar
    // yang menunda dan tanpa entrance yang terputar ulang.
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('kartu terkunci yang dibuka lalu ditutup ikut animasi keluar', () => {
    vi.useFakeTimers();
    const tutup = vi.fn();
    const { rerender } = render(
      <LembarBawah terbuka tutup={tutup} judul="Contoh" bisaDitutup={false}>
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    rerender(
      <LembarBawah terbuka={false} tutup={tutup} judul="Contoh" bisaDitutup={false}>
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    expect(screen.getByRole('region', { name: 'Contoh' })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(MS_PENGAMAN_LEMBAR);
    });
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('fokus kembali ke pemicu setelah tutup', async () => {
    const pemicu = document.createElement('button');
    pemicu.textContent = 'Buka';
    document.body.appendChild(pemicu);
    pemicu.focus();
    const tutup = vi.fn();
    const { rerender } = render(
      <LembarBawah terbuka tutup={tutup} judul="Contoh">
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    expect(screen.getByRole('dialog', { name: 'Contoh' })).toBeTruthy();
    rerender(
      <LembarBawah terbuka={false} tutup={tutup} judul="Contoh">
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    await act(async () => {
      await new Promise((selesai) => setTimeout(selesai, 10));
    });
    expect(document.activeElement).toBe(pemicu);
    pemicu.remove();
  });

  it('pulihkanFokus=false tidak mengembalikan fokus ke pemicu saat pemanggil mengatur fokus sendiri', async () => {
    const pemicu = document.createElement('button');
    pemicu.textContent = 'Buka';
    const sasaran = document.createElement('p');
    sasaran.tabIndex = -1;
    document.body.append(pemicu, sasaran);
    pemicu.focus();
    const tutup = vi.fn();
    const { rerender } = render(
      <LembarBawah terbuka tutup={tutup} judul="Contoh" pulihkanFokus={false}>
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    expect(screen.getByRole('dialog', { name: 'Contoh' })).toBeTruthy();
    rerender(
      <LembarBawah terbuka={false} tutup={tutup} judul="Contoh" pulihkanFokus={false}>
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    sasaran.focus();
    await act(async () => {
      await new Promise((selesai) => setTimeout(selesai, 10));
    });
    expect(document.activeElement).toBe(sasaran);
    pemicu.remove();
    sasaran.remove();
  });

  it('sisi kanan menandai panel slideover tanpa mengubah peran dialog', () => {
    tampil({ sisi: 'kanan' });
    const dialog = screen.getByRole('dialog', { name: 'Contoh' });
    expect(dialog.classList.contains('lembar-kanan')).toBe(true);
  });

  it('tidak ada peringatan PressResponder saat buka dan tutup', () => {
    const anggap = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { unmount } = render(
      <LembarBawah terbuka tutup={() => {}} judul="Contoh">
        <p>Isi ringkas</p>
      </LembarBawah>,
    );
    unmount();
    expect(anggap).not.toHaveBeenCalledWith(expect.stringContaining('PressResponder'));
    anggap.mockRestore();
  });
});
