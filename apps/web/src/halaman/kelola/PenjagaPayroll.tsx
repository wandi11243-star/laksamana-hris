import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useToday } from '../../lib/today';

// Narrow payroll gate: stricter than TataLetakKelola's general bolehKelola
// check. Only full-scope HR (lingkup 'semua', i.e. the payroll admins and
// the owner) may open payroll screens; division heads and crew bounce to
// the crew home. There is no dedicated server-side payroll role yet — when
// the backend ships one, narrow bolehPayroll() onto it here.
export function bolehPayroll(today: { lingkup?: string } | null | undefined): boolean {
  return today?.lingkup === 'semua';
}

export function PenjagaPayroll({ children }: { children: ReactNode }) {
  const today = useToday();
  if (today.isPending) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  if (today.isError || !bolehPayroll(today.data)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
