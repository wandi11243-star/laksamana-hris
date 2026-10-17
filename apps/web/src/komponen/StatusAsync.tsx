import { useEffect, useState, type ReactNode } from 'react';
import { MS_TUNDA_MEMUAT } from '../lib/gerak';

// One async-state wrapper for every data screen: loading, empty, error
// (with retry) and offline each get their own first-class view. Loading
// waits 300ms first so fast responses never flash.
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
      <div role="status" className="kartu">
        <p className="font-medium text-ink">Tidak ada koneksi internet.</p>
        <p className="mt-1 text-sm text-steel">Absen hanya bisa dikirim saat online. Data yang tampil mungkin kedaluwarsa.</p>
        <button
          type="button"
          onClick={cobaLagi}
          className="btn btn-primer mt-3"
        >
          Coba lagi
        </button>
      </div>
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
      <div role="alert" className="kartu galat-masuk">
        <p className="font-medium text-ink">Gagal memuat.</p>
        <p className="mt-1 text-sm text-steel">{salah}</p>
        <button
          type="button"
          onClick={cobaLagi}
          className="btn btn-primer mt-3"
        >
          Coba lagi
        </button>
      </div>
    );
  }
  if (kosong) {
    return (
      <div role="status" className="kartu text-steel">
        Belum ada data.
      </div>
    );
  }
  return <>{children()}</>;
}
