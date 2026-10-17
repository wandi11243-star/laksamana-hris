import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Peta } from './Peta';

vi.mock('./PetaIsi', () => {
  throw new Error('modul peta gagal dimuat');
});

describe('Peta', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('modul gagal dimuat menampilkan catatan tanpa menahan layar', async () => {
    render(
      <div>
        <p>Formulir tetap jalan</p>
        <Peta />
      </div>,
    );
    expect(await screen.findByText('Peta tidak bisa dimuat.')).toBeTruthy();
    expect(screen.getByText('Formulir tetap jalan')).toBeTruthy();
  });
});
