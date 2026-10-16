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
      <div role="status" className="rounded border border-garis bg-white p-4">
        <p className="font-medium">Tidak ada koneksi internet.</p>
        <p className="mt-1 text-sm text-bisik">Absen hanya bisa dikirim saat online. Data yang tampil mungkin kedaluwarsa.</p>
        <button
          type="button"
          onClick={cobaLagi}
          className="mt-3 min-h-11 rounded bg-emas px-4 py-2 font-medium text-white"
        >
          Coba lagi
        </button>
      </div>
    );
  }
  if (status === 'memuat') {
    return (
      <div role="status" aria-live="polite" className="p-4 text-bisik">
        Memuat…
      </div>
    );
  }
  if (status === 'gagal') {
    return (
      <div role="alert" className="rounded border border-garis bg-white p-4">
        <p className="font-medium">Gagal memuat.</p>
        <p className="mt-1 text-sm text-bisik">{salah}</p>
        <button
          type="button"
          onClick={cobaLagi}
          className="mt-3 min-h-11 rounded bg-emas px-4 py-2 font-medium text-white"
        >
          Coba lagi
        </button>
      </div>
    );
  }
  if (kosong) {
    return (
      <div role="status" className="rounded border border-garis bg-white p-4 text-bisik">
        Belum ada data.
      </div>
    );
  }
  return <>{children()}</>;
}
