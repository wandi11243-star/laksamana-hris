import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Proses } from './Proses';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function Layar({ ms }: { ms: number }) {
  useQuery({ queryKey: ['contoh', ms], queryFn: () => new Promise((selesai) => setTimeout(() => selesai(1), ms)) });
  return null;
}

function pasang(ms: number) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Proses />
        <Layar ms={ms} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const maju = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

test('data lambat menampilkan layar sibuk sampai datanya tiba', async () => {
  pasang(1000);
  await maju(200);
  expect(screen.queryByRole('status')).toBeNull();
  await maju(200);
  expect(screen.getByRole('status').textContent).toContain('Memuat data…');
  await maju(800);
  expect(screen.queryByRole('status')).toBeNull();
});

test('data cepat tidak pernah menutup layar', async () => {
  pasang(100);
  await maju(99);
  expect(screen.queryByRole('status')).toBeNull();
  await maju(1000);
  expect(screen.queryByRole('status')).toBeNull();
});

test('permintaan yang menggantung tidak menutup layar selamanya', async () => {
  pasang(60_000);
  await maju(1000);
  expect(screen.getByRole('status')).toBeTruthy();
  await maju(15_000);
  expect(screen.queryByRole('status')).toBeNull();
});
