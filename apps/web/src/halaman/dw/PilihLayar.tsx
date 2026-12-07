import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { pesanError } from '@laksamana/api';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { adalahDw } from '../../lib/akun-dw';
import { useToday } from '../../lib/today';

// While /hris/me/today is unanswered the page says so (and offers a retry when it
// fails); a blank screen reads as a crash.
function MenungguToday({ today }: { today: ReturnType<typeof useToday> }) {
  const daring = useDaring();
  return (
    <StatusAsync
      status={today.isError ? 'gagal' : 'memuat'}
      kosong={false}
      salah={today.error ? pesanError((today.error as { code?: string }).code ?? '', 'Gagal memuat data hari ini.') : ''}
      cobaLagi={() => void today.refetch()}
      offline={!daring}
    >{() => null}</StatusAsync>
  );
}

// One route, two screens: a Pekerja Harian login gets the DW version, staff
// the usual one. Nothing renders until /hris/me/today says which it is, so a
// DW never mounts a staff screen (whose calls the server would refuse).
export function PilihLayar({ kru, dw }: { kru: ReactNode; dw: ReactNode }) {
  const today = useToday();
  if (today.isPending || today.isError) return <MenungguToday today={today} />;
  return <>{adalahDw(today.data) ? dw : kru}</>;
}

// "/" for a DW is its schedule; staff keep Beranda.
export function PilihBeranda({ kru }: { kru: ReactNode }) {
  const today = useToday();
  if (today.isPending || today.isError) return <MenungguToday today={today} />;
  return adalahDw(today.data) ? <Navigate to="/jadwal-saya" replace /> : <>{kru}</>;
}
