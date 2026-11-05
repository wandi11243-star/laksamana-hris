import { useEffect, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useDaring } from '../../komponen/StatusAsync';
import { useToday } from '../../lib/today';

// Narrow payroll gate: stricter than TataLetakKelola's general bolehKelola
// check. Only full-scope HR (lingkup 'semua', i.e. the payroll admins and
// the owner) may open payroll screens; division heads and crew bounce to
// the crew home. There is no dedicated server-side payroll role yet — when
// the backend ships one, narrow bolehPayroll() onto it here.
export function bolehPayroll(today: { lingkup?: string } | null | undefined): boolean {
  return today?.lingkup === 'semua';
}

// Offline cache: the first successful online check stores the scope locally,
// so a later offline open can still pass the gate (I3). Without any cached
// scope the screen needs one online visit first — the redirect below.
const KUNCI_LINGKUP = 'hris_lingkup';

export function bacaLingkupCache(): string | null {
  try {
    const v = localStorage.getItem(KUNCI_LINGKUP);
    return typeof v === 'string' && v !== '' ? v : null;
  } catch {
    return null;
  }
}

// Kepala Divisi decide the first approval step, so the overtime and claim
// queues also open for scope 'divisi' (the server narrows them to the
// divisions they head). Every other payroll screen stays full-scope.
export function PenjagaPayroll({ children, kepalaBoleh = false }: { children: ReactNode; kepalaBoleh?: boolean }) {
  const today = useToday();
  const { sesi } = useAuth();
  const daring = useDaring();

  const lingkup = today.data?.lingkup;

  useEffect(() => {
    if (lingkup) {
      try {
        localStorage.setItem(KUNCI_LINGKUP, lingkup);
      } catch {
        // Cache-only: a full disk never blocks the gate itself.
      }
    }
  }, [lingkup]);

  if (today.isPending) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  if (today.data) {
    if (!bolehPayroll(today.data) && !(kepalaBoleh && today.data.lingkup === 'divisi')) return <Navigate to="/" replace />;
    return <>{children}</>;
  }
  // Offline (or error) with a locally cached full-scope session: keep the
  // payroll screen open; each screen already shows its own offline banner
  // via useDaring/StatusAsync. Needs one online visit first to seed the
  // cache — until then an offline open bounces home.
  if (today.isError) {
    const cache = bacaLingkupCache();
    if (cache === 'semua' && sesi !== null) {
      return (
        <>
          {!daring && (
            <p role="status" className="p-6 text-sm font-medium text-steel">
              Luring — menampilkan data tersimpan. Perubahan hanya tersimpan saat online.
            </p>
          )}
          {children}
        </>
      );
    }
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
