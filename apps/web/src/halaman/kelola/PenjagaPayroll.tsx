import { useEffect, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../../lib/auth';
import { useDaring } from '../../komponen/StatusAsync';
import { useToday } from '../../lib/today';

// Narrow payroll gate: stricter than TataLetakKelola's general bolehKelola
// check. Full-scope HR (lingkup 'semua', i.e. the payroll admins and the
// owner) opens every payroll screen; division heads and crew bounce to the
// crew home. Finance gets Run, Laporan and slips only, and the caller asks
// for that with financeBoleh.
export function bolehPayroll(today: { lingkup?: string } | null | undefined): boolean {
  return today?.lingkup === 'semua';
}

// Offline cache: the first successful online check stores the scope — and
// whether the user was Finance — so a later offline open can still pass the
// gate (I3). Without any cached scope the screen needs one online visit
// first, hence the redirect below.
const KUNCI_LINGKUP = 'hris_lingkup';
const KUNCI_FINANCE = 'hris_finance';

export function bacaLingkupCache(): string | null {
  try {
    const v = localStorage.getItem(KUNCI_LINGKUP);
    return typeof v === 'string' && v !== '' ? v : null;
  } catch {
    return null;
  }
}

export function bacaFinanceCache(): boolean {
  try {
    return localStorage.getItem(KUNCI_FINANCE) === '1';
  } catch {
    return false;
  }
}

// Kepala Divisi decide the first approval step, so the overtime and claim
// queues also open for scope 'divisi' (the server narrows them to the
// divisions they head). Every other payroll screen stays full-scope.
export function PenjagaPayroll({
  children,
  kepalaBoleh = false,
  financeBoleh = false,
}: {
  children: ReactNode;
  kepalaBoleh?: boolean;
  financeBoleh?: boolean;
}) {
  const today = useToday();
  const { sesi } = useAuth();
  const daring = useDaring();

  const lingkup = today.data?.lingkup;
  const finance = today.data?.bolehFinance === true;

  useEffect(() => {
    if (lingkup) {
      try {
        localStorage.setItem(KUNCI_LINGKUP, lingkup);
        localStorage.setItem(KUNCI_FINANCE, finance ? '1' : '0');
      } catch {
        // Cache-only: a full disk never blocks the gate itself.
      }
    }
  }, [lingkup, finance]);

  if (today.isPending) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  if (today.data) {
    if (!bolehPayroll(today.data)
      && !(financeBoleh && finance)
      && !(kepalaBoleh && today.data.lingkup === 'divisi')) return <Navigate to="/" replace />;
    return <>{children}</>;
  }
  // Offline (or error) with a locally cached session: keep the payroll screen
  // open; each screen already shows its own offline banner via
  // useDaring/StatusAsync. Needs one online visit first to seed the cache —
  // until then an offline open bounces home.
  if (today.isError) {
    const cache = bacaLingkupCache();
    const bolehLuring = (cache === 'semua') || (financeBoleh && cache !== null && bacaFinanceCache());
    if (bolehLuring && sesi !== null) {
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
