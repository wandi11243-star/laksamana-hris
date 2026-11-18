import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { adalahDw } from '../../lib/akun-dw';
import { useToday } from '../../lib/today';

// One route, two screens: a Pekerja Harian login gets the DW version, staff
// the usual one. Nothing renders until /hris/me/today says which it is, so a
// DW never mounts a staff screen (whose calls the server would refuse).
export function PilihLayar({ kru, dw }: { kru: ReactNode; dw: ReactNode }) {
  const today = useToday();
  if (today.isPending) return null;
  return <>{adalahDw(today.data) ? dw : kru}</>;
}

// "/" for a DW is its schedule; staff keep Beranda.
export function PilihBeranda({ kru }: { kru: ReactNode }) {
  const today = useToday();
  if (today.isPending) return null;
  return adalahDw(today.data) ? <Navigate to="/jadwal-saya" replace /> : <>{kru}</>;
}
