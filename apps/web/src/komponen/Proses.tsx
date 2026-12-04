import { Component, useEffect, useState, type ReactNode } from 'react';
import { useIsFetching } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { MS_TUNDA_MEMUAT } from '../lib/gerak';
import { useHalamanDimuat } from '../lib/muat-halaman';

// The Office busy screen: a gold line across the top on every page change and,
// when the change is slow, the app icon with a sliding bar over a blurred page.
// A change lasts until the screen's code and its first data have arrived.

/** Data that starts loading this long after a page change still belongs to it. */
const MS_TENANG = 150;
/** A hanging request must not keep the screen covered. */
const MS_BATAS = 15_000;

export function Proses() {
  const { pathname } = useLocation();
  const memuatKode = useHalamanDimuat();
  // Only first loads: a background refresh keeps its old data on screen.
  const memuatData = useIsFetching({ predicate: (q) => q.state.data === undefined }) > 0;
  const [pindah, setPindah] = useState({ ke: pathname, aktif: true });
  if (pindah.ke !== pathname) setPindah({ ke: pathname, aktif: true });
  const barusPindah = pindah.aktif;

  useEffect(() => {
    const t = window.setTimeout(() => setPindah((p) => ({ ...p, aktif: false })), MS_BATAS);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!barusPindah || memuatData || memuatKode) return;
    const t = window.setTimeout(() => setPindah((p) => ({ ...p, aktif: false })), MS_TENANG);
    return () => window.clearTimeout(t);
  }, [barusPindah, memuatData, memuatKode, pathname]);

  const teks = memuatKode ? 'Membuka halaman…' : barusPindah && memuatData ? 'Memuat data…' : '';
  const sibuk = teks !== '';
  const [lama, setLama] = useState(false);
  useEffect(() => {
    if (!sibuk) {
      setLama(false);
      return;
    }
    const t = window.setTimeout(() => setLama(true), MS_TUNDA_MEMUAT);
    return () => window.clearTimeout(t);
  }, [sibuk]);

  return (
    <>
      <div aria-hidden className="garis-pindah print:hidden" data-jalan={barusPindah || memuatKode || undefined} />
      {sibuk && lama && <LayarSibuk teks={teks} />}
    </>
  );
}

function LayarSibuk({ teks }: { teks: string }) {
  return (
    <div role="status" aria-live="polite" className="layar-sibuk print:hidden">
      <img src="/ikon-192.png" alt="" width={72} height={72} className="size-18" />
      <div className="muat-bar" aria-hidden />
      <p className="max-w-xs px-4 text-center text-sm text-slate">{teks}</p>
    </div>
  );
}

/**
 * A screen whose code cannot be downloaded (offline, or replaced by a newer
 * deploy) says so instead of leaving a blank page. React keeps the failed
 * import, so only a reload retries it.
 */
export class BatasMuat extends Component<{ children: ReactNode }, { gagal: boolean }> {
  state = { gagal: false };

  static getDerivedStateFromError() {
    return { gagal: true };
  }

  render() {
    if (!this.state.gagal) return this.props.children;
    return (
      <main role="alert" className="mx-auto flex max-w-md flex-col items-start gap-3 p-6">
        <h1 className="judul-halaman text-ink">Halaman gagal dibuka</h1>
        <p className="text-sm text-slate">Periksa koneksi, lalu muat ulang aplikasi.</p>
        <Button onClick={() => window.location.reload()}>Muat ulang</Button>
      </main>
    );
  }
}
