import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { pesanError } from '@laksamana/api';
import { StatusAsync, useDaring } from '../../komponen/StatusAsync';
import { adalahDw } from '../../lib/akun-dw';
import { diKomputer } from '../../lib/peramban';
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

// "/" for a DW is its schedule; staff keep Beranda. On a computer, people who run
// Kelola start there instead, but only when the site is opened or right after
// login: the first router entry has the key 'default', so a later click on
// Beranda still shows Beranda.
export function PilihBeranda({ kru }: { kru: ReactNode }) {
  const today = useToday();
  const { key, state } = useLocation();
  if (today.isPending || today.isError) return <MenungguToday today={today} />;
  if (adalahDw(today.data)) return <Navigate to="/jadwal-saya" replace />;
  const baruBuka = key === 'default' || (state as { baruMasuk?: boolean } | null)?.baruMasuk === true;
  const pengelola = today.data?.bolehKelola === true || today.data?.bolehFinance === true || today.data?.lingkup === 'semua';
  if (baruBuka && pengelola && diKomputer()) return <Navigate to="/kelola" replace />;
  return <>{kru}</>;
}
