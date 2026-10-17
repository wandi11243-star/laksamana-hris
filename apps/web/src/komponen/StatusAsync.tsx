import type { ReactNode } from 'react';

// One async-state wrapper for every data screen: loading, empty, error
// (with retry) and offline each get their own first-class view.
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
    return (
      <div role="status" aria-live="polite" className="p-4 text-steel">
        Memuat…
      </div>
    );
  }
  if (status === 'gagal') {
    return (
      <div role="alert" className="kartu">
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
