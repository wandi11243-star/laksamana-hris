import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../lib/auth';
import { TOKEN_KEY } from '../lib/konfig';
import { PERISTIWA_PIN_WAJIB } from '../lib/peristiwa';
import { Penjaga } from './Penjaga';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(status >= 400 ? { error: data } : { data }), { status });
}

function pasang() {
  return render(
    <MemoryRouter initialEntries={['/rahasia']}>
      <PenyediaAuth>
        <Routes>
          <Route path="/masuk" element={<p>Halaman masuk</p>} />
          <Route element={<Penjaga />}>
            <Route path="/rahasia" element={<p>Isi rahasia</p>} />
          </Route>
        </Routes>
      </PenyediaAuth>
    </MemoryRouter>,
  );
}

function isi(label: string, nilai: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value: nilai } });
}

describe('Ganti PIN wajib', () => {
  beforeEach(() => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem('hris_nama', 'Rani');
    localStorage.setItem('hris_ganti_pin', '1');
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('shows the PIN screen instead of the page while the flag is set', () => {
    pasang();
    expect(screen.getByRole('heading', { name: 'Ganti PIN dulu' })).toBeInTheDocument();
    expect(screen.queryByText('Isi rahasia')).toBeNull();
  });

  it('refuses weak PINs and a mismatch before calling the server', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    pasang();
    isi('PIN sekarang', '1111');
    isi('PIN baru', '1234');
    isi('Ulangi PIN baru', '1234');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan PIN baru' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/berurutan/);
    isi('PIN baru', '4829');
    isi('Ulangi PIN baru', '4820');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan PIN baru' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Ulangi PIN baru/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves the new PIN, lifts the gate and opens the page', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ changed: true }));
    pasang();
    isi('PIN sekarang', '1111');
    isi('PIN baru', '4829');
    isi('Ulangi PIN baru', '4829');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan PIN baru' }));
    expect(await screen.findByText('Isi rahasia')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/me\/pin$/);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ currentPin: '1111', newPin: '4829' });
    expect(localStorage.getItem('hris_ganti_pin')).toBeNull();
  });

  it('says the old PIN is wrong when the server refuses it', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ code: 'invalid_credentials', message: 'Current PIN is wrong.' }, 422));
    pasang();
    isi('PIN sekarang', '9999');
    isi('PIN baru', '4829');
    isi('Ulangi PIN baru', '4829');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan PIN baru' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('PIN lama salah.');
    expect(screen.queryByText('Isi rahasia')).toBeNull();
  });

  it('signs out from the PIN screen', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ loggedOut: true }));
    pasang();
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    await waitFor(() => expect(screen.getByText('Halaman masuk')).toBeInTheDocument());
    expect(localStorage.getItem('hris_ganti_pin')).toBeNull();
  });

  it('shows the PIN screen when the server answers pin_wajib_ganti mid-session', () => {
    localStorage.removeItem('hris_ganti_pin');
    pasang();
    expect(screen.getByText('Isi rahasia')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event(PERISTIWA_PIN_WAJIB));
    });
    expect(screen.getByRole('heading', { name: 'Ganti PIN dulu' })).toBeInTheDocument();
    expect(localStorage.getItem('hris_ganti_pin')).toBe('1');
  });
});

describe('Akun pekerja harian baru', () => {
  beforeEach(() => {
    localStorage.setItem(TOKEN_KEY, 'tok');
    localStorage.setItem('hris_nama', 'Rani');
    localStorage.setItem('hris_ganti_pin', '1');
    localStorage.setItem('hris_dw_username', '');
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('meminta username bersama PIN baru, lalu membuka halaman', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ changed: true }));
    pasang();
    expect(screen.getByRole('heading', { name: 'Buat akunmu' })).toBeInTheDocument();
    isi('PIN sekarang', '111222');
    isi('PIN baru', '482913');
    isi('Ulangi PIN baru', '482913');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan username dan PIN' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Username 3 sampai 30/);
    expect(fetchMock).not.toHaveBeenCalled();

    isi('Username', ' RaniPutri ');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan username dan PIN' }));
    expect(await screen.findByText('Isi rahasia')).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ currentPin: '111222', newPin: '482913', username: 'raniputri' });
  });

  it('menampilkan pesan bila username sudah dipakai', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ code: 'username_taken', message: 'x' }, 422));
    pasang();
    isi('Username', 'raniputri');
    isi('PIN sekarang', '111222');
    isi('PIN baru', '482913');
    isi('Ulangi PIN baru', '482913');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan username dan PIN' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username itu sudah dipakai');
  });
});
