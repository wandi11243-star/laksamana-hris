import { cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Disiplin } from './Disiplin';
import { PenyediaAuth } from '../../lib/auth';

function json(data: unknown): Response {
  return new Response(JSON.stringify({ data }), { status: 200 });
}

describe('Disiplin rentang bulan', () => {
  beforeEach(() => {
    localStorage.setItem('hris_token', 'tes');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 17, 12) });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('meminta pelanggaran sampai hari terakhir November', async () => {
    const f = vi.fn(async () => json([]));
    global.fetch = f as never;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Disiplin />
        </PenyediaAuth>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(f.mock.calls.some((c) => String((c as unknown[])[0]).includes('/hris/pelanggaran?dari=2026-11-01&sampai=2026-11-30'))).toBe(true),
    );
  });
});
