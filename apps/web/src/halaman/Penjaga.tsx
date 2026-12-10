import { Navigate, Outlet } from 'react-router';
import { LayarIzinNotifikasi } from '../komponen/LayarIzinNotifikasi';
import { useAuth } from '../lib/auth';
import { GantiPin } from './GantiPin';

export function Penjaga() {
  const { sesi } = useAuth();
  if (!sesi) return <Navigate to="/masuk" replace />;
  // A default or weak PIN (1111, 0000, 1234, ...) blocks every page until it is replaced.
  if (sesi.harusGantiPin) return <GantiPin />;
  return (
    <>
      <Outlet />
      <LayarIzinNotifikasi />
    </>
  );
}
