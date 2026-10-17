import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusAsync } from './StatusAsync';
import { MS_TUNDA_MEMUAT } from '../lib/gerak';

describe('StatusAsync', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('menunda teks memuat 300ms lalu fade masuk', () => {
    vi.useFakeTimers();
    render(
      <StatusAsync status="memuat" kosong={false} salah="" cobaLagi={() => {}} offline={false}>
        {() => null}
      </StatusAsync>,
    );
    expect(screen.queryByText(/memuat/i)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(MS_TUNDA_MEMUAT - 1);
    });
    expect(screen.queryByText(/memuat/i)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    const teks = screen.getByText(/memuat/i);
    expect(teks.className).toMatch(/memuat-pudar/);
  });

  it('gagal langsung tampil dengan animasi galat', () => {
    render(
      <StatusAsync status="gagal" kosong={false} salah="putus" cobaLagi={() => {}} offline={false}>
        {() => null}
      </StatusAsync>,
    );
    expect(screen.getByText(/gagal memuat/i).closest('.galat-masuk')).toBeTruthy();
  });
});
