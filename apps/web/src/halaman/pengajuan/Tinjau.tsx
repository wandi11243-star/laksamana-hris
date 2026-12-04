import type { ReactNode } from 'react';
import type { Pemutus } from './bersama';
import { teksPemutus } from './bersama';

export function Tinjau({
  baris,
  pemutus,
  pemutusTeks,
  catatanKirim,
  kirim,
  sibuk,
  salah,
  terkunci = false,
}: {
  baris: { label: string; nilai: ReactNode }[];
  pemutus: Pemutus;
  pemutusTeks?: string;
  catatanKirim?: string;
  kirim: () => Promise<void>;
  sibuk: boolean;
  salah: string;
  terkunci?: boolean;
}) {
  return (
    <section aria-label="Tinjau pengajuan" className="flex flex-col gap-4">
      <div>
        <h2 className="text-ink text-lg font-bold lg:text-xl">Pastikan detailnya benar</h2>
        <p className="mt-1 text-steel">Periksa kembali informasi pengajuan sebelum dikirim.</p>
      </div>
      <dl className="rounded-2xl border border-hairline p-4">
        {baris.map(({ label, nilai }) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-hairline-soft py-3 last:border-0">
            <dt className="text-steel">{label}</dt>
            <dd className="text-right font-medium text-ink">{nilai}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-2xl border border-hairline p-4">
        <p className="text-sm text-steel">Diajukan ke</p>
        <p className="mt-2 font-semibold text-ink">{pemutusTeks ?? teksPemutus(pemutus)}</p>
      </div>
      {catatanKirim && <p className="text-sm text-steel">{catatanKirim}</p>}
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      <button
        type="button"
        onClick={() => void kirim()}
        disabled={sibuk || terkunci}
        className="min-h-12 w-full rounded-field bg-primary px-6 py-3 font-semibold text-on-primary shadow-md shadow-gold/25 disabled:opacity-60"
      >
        {sibuk ? 'Mengirim…' : 'Kirim pengajuan'}
      </button>
    </section>
  );
}
