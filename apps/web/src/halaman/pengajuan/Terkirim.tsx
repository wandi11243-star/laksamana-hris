import { CheckCircle } from '@phosphor-icons/react';
import { Link } from 'react-router';

export function Terkirim({ ringkasan, lihat }: { ringkasan: string; lihat: () => void }) {
  return (
    <section aria-label="Pengajuan terkirim" className="flex flex-col items-center gap-4 py-8 text-center">
      <CheckCircle size={56} weight="fill" className="text-moss-dark" aria-hidden />
      <h2 className="text-2xl font-semibold text-ink">Pengajuan terkirim</h2>
      <p className="max-w-md text-steel">{ringkasan}</p>
      <button type="button" onClick={lihat} className="min-h-12 w-full rounded-full bg-ink px-6 py-3 font-semibold text-white">
        Lihat pengajuan saya
      </button>
      <Link to="/" className="inline-flex min-h-11 items-center px-4 font-medium text-ink underline underline-offset-4">
        Kembali ke Beranda
      </Link>
    </section>
  );
}
