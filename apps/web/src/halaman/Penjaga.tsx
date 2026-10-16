import { Navigate, Outlet } from 'react-router';
import { useAuth } from '../lib/auth';

export function Penjaga() {
  const { sesi } = useAuth();
  if (!sesi) return <Navigate to="/masuk" replace />;
  return <Outlet />;
}
