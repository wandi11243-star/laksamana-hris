import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { LembarBawah } from './LembarBawah';

// Dismiss luar milik RAC; yang diuji di sini kontrak milik kita: prop
// tutupLuar diteruskan sebagai isDismissable ke Modal, default terkunci.
vi.mock('react-aria-components', async (impor) => {
  const asli = (await impor()) as object;
  return {
    ...asli,
    Modal: ({ children, className, isDismissable }: { children: ReactNode; className?: string; isDismissable?: boolean }) => (
      <div className={className} data-uji-tutup-luar={isDismissable === true ? 'ya' : 'tidak'}>
        {children}
      </div>
    ),
  };
});

function tampil(tutupLuar?: boolean) {
  render(
    <LembarBawah terbuka tutup={() => {}} judul="Contoh" tutupLuar={tutupLuar}>
      <p>Isi ringkas</p>
    </LembarBawah>,
  );
}

describe('LembarBawah tutupLuar', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('default terkunci: isDismissable tidak diset', () => {
    tampil();
    expect(screen.getByRole('dialog', { name: 'Contoh' })).toBeTruthy();
    expect(document.querySelector('.lembar-luar')?.getAttribute('data-uji-tutup-luar')).toBe('tidak');
  });

  it('tutupLuar meneruskan isDismissable ke Modal', () => {
    tampil(true);
    expect(screen.getByRole('dialog', { name: 'Contoh' })).toBeTruthy();
    expect(document.querySelector('.lembar-luar')?.getAttribute('data-uji-tutup-luar')).toBe('ya');
  });
});
