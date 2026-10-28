import type { UseQueryResult } from '@tanstack/react-query';
import type { TodayResponse } from '@laksamana/api';
import { klien } from './api';
import { useQueryAman } from './query-aman';

// Kunci bersama untuk /hris/me/today: satu entri cache untuk semua layar,
// jadi satu mount Kelola hanya memicu satu fetch per staleTime.
export const KUNCI_TODAY = ['today'];

export function useToday(opsi?: { enabled?: boolean }): UseQueryResult<TodayResponse> {
  return useQueryAman<TodayResponse>(KUNCI_TODAY, () => klien.get<TodayResponse>('/hris/me/today'), {
    enabled: opsi?.enabled ?? true,
    staleTime: 60_000,
  });
}
