import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useEffect } from 'react';
import { sesiMati } from '../lib/api';
import { useAuth } from '../lib/auth';

// Authenticated query: a dead session logs out, the guard routes to /masuk.
export function useQueryAman<T>(key: string[], ambil: () => Promise<T>, opsi?: { enabled?: boolean; staleTime?: number; tahanData?: boolean }): UseQueryResult<T> {
  const { keluar } = useAuth();
  const q = useQuery({ queryKey: key, queryFn: ambil, retry: false, enabled: opsi?.enabled ?? true, ...(opsi?.staleTime !== undefined ? { staleTime: opsi.staleTime } : {}), ...(opsi?.tahanData ? { placeholderData: keepPreviousData } : {}) });
  useEffect(() => {
    if (q.isError && sesiMati(q.error)) void keluar();
  }, [q.isError, q.error, keluar]);
  return q;
}
