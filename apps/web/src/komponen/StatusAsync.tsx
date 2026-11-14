import { useEffect, useState, type ReactNode } from 'react';
import { ArrowClockwise } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { MS_TUNDA_MEMUAT } from '../lib/gerak';

// One async-state wrapper for every data screen: loading, empty, error
// (with retry) and offline each get their own first-class view. Loading
// waits 300ms first so fast responses never flash.
//
// useDaring is the live online probe every screen should use for the
// `offline` prop: navigator.onLine alone is a one-time snapshot, so an
// offline banner fed by it would stick until the next unrelated render.
export function useDaring(): boolean {
  const [daring, setDaring] = useState(typeof navigator === 'undefined' || navigator.onLine);
  useEffect(() => {
    const nyala = () => setDaring(true);
    const mati = () => setDaring(false);
    window.addEventListener('online', nyala);
    window.addEventListener('offline', mati);
    return () => {
      window.removeEventListener('online', nyala);
      window.removeEventListener('offline', mati);
    };
  }, []);
  return daring;
}
export function StatusAsync({
  status,
  kosong,
  salah,
  cobaLagi,
  offline,
  children,
}: {
  status: 'memuat' | 'siap' | 'gagal';
  kosong: boolean;
  salah: string;
  cobaLagi: () => void;
  offline: boolean;
  children: () => ReactNode;
}) {
  const [tunda, setTunda] = useState(status === 'memuat');
  useEffect(() => {
    if (status !== 'memuat') {
      setTunda(false);
      return;
    }
    setTunda(true);
    const t = window.setTimeout(() => setTunda(false), MS_TUNDA_MEMUAT);
    return () => window.clearTimeout(t);
  }, [status]);
  if (offline) {
    return (
      <Card role="status">
        <p className="font-medium text-ink">Tidak ada koneksi internet.</p>
        <p className="mt-1 text-sm text-steel">Perubahan hanya tersimpan saat online. Data yang tampil mungkin kedaluwarsa.</p>
        <Button onClick={cobaLagi} className="mt-3">
          <ArrowClockwise size={18} aria-hidden />
          Coba lagi
        </Button>
      </Card>
    );
  }
  if (status === 'memuat') {
    if (tunda) return null;
    return (
      <div role="status" aria-live="polite" className="memuat-pudar p-4 text-steel">
        Memuat…
      </div>
    );
  }
  if (status === 'gagal') {
    return (
      <Card role="alert" className="galat-masuk">
        <p className="font-medium text-ink">Gagal memuat.</p>
        <p className="mt-1 text-sm text-steel">{salah}</p>
        <Button onClick={cobaLagi} className="mt-3">
          <ArrowClockwise size={18} aria-hidden />
          Coba lagi
        </Button>
      </Card>
    );
  }
  if (kosong) {
    return (
      <Card role="status" className="text-steel">
        Belum ada data.
      </Card>
    );
  }
  return <>{children()}</>;
}
