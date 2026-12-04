import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { CheckCircle } from '@phosphor-icons/react';
import { LembarBawah } from '../../komponen/LembarBawah';

interface StateTerkirim {
  terkirim?: string;
}

// A sent request returns to the Pengajuan hub, which confirms it in a sheet
// over the crew's own list instead of a dead-end full page.
export function Terkirim({ ringkasan }: { ringkasan: string }) {
  const navigasi = useNavigate();
  useEffect(() => {
    navigasi('/pengajuan', { replace: true, state: { terkirim: ringkasan } satisfies StateTerkirim });
  }, [navigasi, ringkasan]);
  return null;
}

export function LembarTerkirim() {
  const lokasi = useLocation();
  const navigasi = useNavigate();
  const ringkasan = (lokasi.state as StateTerkirim | null)?.terkirim ?? '';
  // Clearing the state keeps a refresh or back step from reopening the sheet.
  const tutup = () => navigasi(lokasi.pathname, { replace: true, state: null });
  return (
    <LembarBawah terbuka={ringkasan !== ''} tutup={tutup} tutupLuar judul="Pengajuan terkirim">
      <div className="flex flex-col gap-4">
        <p className="flex items-start gap-3 text-ink">
          <CheckCircle size={28} weight="fill" className="shrink-0 text-moss-dark" aria-hidden />
          <span>{ringkasan}</span>
        </p>
        <p className="text-sm text-steel">Statusnya bisa dipantau di daftar pengajuanmu.</p>
        <Link to="/pengajuan/saya" replace className="flex min-h-12 w-full items-center justify-center rounded-field bg-primary px-6 py-3 font-semibold text-on-primary shadow-md shadow-gold/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Lihat pengajuan saya
        </Link>
        <button type="button" onClick={tutup} className="min-h-11 w-full rounded-field border border-hairline px-6 font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Selesai
        </button>
      </div>
    </LembarBawah>
  );
}
